import type {CashModelOptions} from './cash-insight-model.mjs';
import type {CashInsightReportingService} from './cash-insight-reporting.mjs';
import type {initialiseReviewRuntime} from '../shopify/review-runtime.mjs';
import type {SupplementalReadService,SupplementalKind} from './supplemental-reader.mjs';
import type {HistoryReadService} from './history-reader.mjs';
export function initialiseHistoryReportingRuntime(config:Parameters<typeof initialiseReviewRuntime>[0],factories:Parameters<typeof initialiseReviewRuntime>[1],options?:{cashModelOptions?:CashModelOptions|null;enabled?:boolean;supplementalEnabled?:boolean;observedSupplementEnabled?:boolean;preparedReporting?:boolean;cashInsightReviewEnabled?:boolean;cashInsightReviewExpiresAt?:string|null;supplementalValidators?:Partial<Record<SupplementalKind,(payload:any,financial:any)=>boolean>>}):Promise<Awaited<ReturnType<typeof initialiseReviewRuntime>> & {historyService?:HistoryReadService;supplementalService?:SupplementalReadService;cashInsightService?:CashInsightReportingService}>;
