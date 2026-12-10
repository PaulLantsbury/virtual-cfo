import {createCashInsightPreviewRouter} from './routes/cash-insight-preview.ts';
import type {CashInsightReportingService} from '../../../experiments/synthetic-company/cash-insight-reporting.mjs';
import {createXeroSummaryMappingRouter,type XeroSummaryMappingDependencies} from './routes/xero-summary-mapping.ts';
import express, { type Express, type RequestHandler } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import router from "./routes";
import {createFinancialReviewRouter, type ReviewService} from "./routes/financial-reviews";
import { logger } from "./lib/logger";
import {xeroOAuthRuntime} from './lib/xero-oauth';
import {createXeroRouter} from './routes/xero';
import {createXeroStagingBootstrapRouter, type XeroBootstrapRouterDependencies} from './routes/xero-staging-bootstrap';
import {mountStagingSpa} from './lib/mount-staging-spa.ts';
import {createXeroMerchantReadinessRouter,type XeroReadinessDependencies} from './routes/xero-merchant-readiness.ts';
import {createXeroAccountingRouter,type XeroAccountingDependencies} from './routes/xero-accounting.ts';
import {safeRequestPath} from './lib/safe-request-path.ts';
import {createProfitReportingRouter,type ProfitReportingService} from './routes/profit-reporting.ts';
import {createSupplementalReportingRouter,type SupplementalReportingService} from './routes/supplemental-reporting.ts';
import {createHistoryReportingRouter,type HistoryReportingService} from './routes/history-reporting.ts';
import {createXeroSavedMappingRouter,type SavedMappingDependencies} from './routes/xero-saved-mapping.ts';

import {createMetaAdsRouter, type MetaAdsRouterDependencies} from './routes/meta-ads.ts';
import {createMetaAdsSpendReportRouter, type MetaAdsSpendReportDependencies} from './routes/meta-ads-spend-report.ts';
import {createGoogleAdsRouter, type GoogleAdsRouterDependencies} from './routes/google-ads.ts';
import {createGoogleAdsSpendReportRouter, type GoogleAdsSpendReportDependencies} from './routes/google-ads-spend-report.ts';

export type MarketingProviderDependencies = Readonly<{
  ownerProxy?: RequestHandler;
  canaryProxy?: RequestHandler;
  meta?: MetaAdsRouterDependencies;
  metaReport?: MetaAdsSpendReportDependencies;
  google?: GoogleAdsRouterDependencies;
  googleReport?: GoogleAdsSpendReportDependencies;
}>;

export function createApp(reviewService?: ReviewService, xeroBootstrap?: XeroBootstrapRouterDependencies, webRoot?:string,xeroReadiness?:XeroReadinessDependencies,profitReporting?:ProfitReportingService,xeroAccounting?:XeroAccountingDependencies,xeroSavedMapping?:SavedMappingDependencies,historyReporting?:HistoryReportingService,supplementalReporting?:SupplementalReportingService,marketing:MarketingProviderDependencies={},cashInsightReporting?:CashInsightReportingService,xeroSummaryMapping?:XeroSummaryMappingDependencies): Express {
const app: Express = express();

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: safeRequestPath(req.url),
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
app.use(cors());
// Exact temporary diagnostics fail closed outside the separately approved finite mode.
for(const path of ['/__night_scout_fictional_logging_canary__/capture','/__night_scout_fictional_logging_canary__/failure'])
 app.all(path,marketing.canaryProxy??((_req,res)=>{res.set('Cache-Control','no-store').status(503).json({unavailable:true});}));
// Mount before general body parsing so review limits and safe errors apply.
app.use("/api/financial-reviews", createFinancialReviewRouter(reviewService));
app.use('/api/profit-reporting',createProfitReportingRouter(profitReporting));
app.use('/api/history-reporting',createHistoryReportingRouter(historyReporting));
app.use('/api/supplemental-reporting',createSupplementalReportingRouter(supplementalReporting));
app.use('/api/cash-insight-preview',createCashInsightPreviewRouter(cashInsightReporting));
// Each router fails closed when its separately opted-in runtime is absent.
app.use('/api/meta-ads',createMetaAdsSpendReportRouter(marketing.metaReport));
app.use('/api/meta-ads',marketing.ownerProxy ?? createMetaAdsRouter(marketing.meta));
app.use('/api/google-ads',createGoogleAdsSpendReportRouter(marketing.googleReport));
app.use('/api/google-ads',marketing.ownerProxy ?? createGoogleAdsRouter(marketing.google));
// Retired operator-only endpoint must never reach the customer SPA or OAuth handlers.
app.use('/api/xero/test-writer',(_req,res)=>{res.set('Cache-Control','no-store').status(404).json({error:'endpoint_unavailable'});});
app.use('/api/xero/staging',createXeroStagingBootstrapRouter(xeroBootstrap));
app.use('/api/xero',createXeroAccountingRouter(xeroAccounting));
app.use('/api/xero',createXeroSavedMappingRouter(xeroSavedMapping));
app.use('/api/xero',createXeroSummaryMappingRouter(xeroSummaryMapping));
app.use('/api/xero',createXeroMerchantReadinessRouter(xeroReadiness));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use('/api/xero',createXeroRouter(xeroOAuthRuntime(process.env)));

app.use("/api", router);

// Keep the staging callback and authenticated Settings UI on one exact origin.
// API paths are mounted first and can never fall through to the SPA.
if(webRoot)mountStagingSpa(app,webRoot);

return app;
}

export default createApp();
