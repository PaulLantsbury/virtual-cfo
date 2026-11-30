import {hostedCashReviewEnabled,cashReviewTimeActive} from '../../../experiments/synthetic-company/cash-insight-hosted-window.mjs';
import {lazy,Suspense} from 'react';
import { Switch, Route, Redirect, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { TimelineProvider } from "@/lib/timeline";
import { AiCfoProvider } from "@/components/AiCfoProvider";
import { AiCfoDrawer } from "@/components/AiCfoDrawer";
import { AuthProvider } from "@/lib/auth/AuthProvider";
import { StoreAccessGate } from "@/components/StoreAccessGate";
import NotFound from "@/pages/not-found";
import Help from "@/pages/help";
import { contextPreservingRedirect } from "@/lib/legacyNavigation";

// Pages
import Landing from "@/pages/landing";
import Login from "@/pages/login";
import Signup from "@/pages/signup";
import FinancialReviewPage from "@/pages/financial-review";
import VerifiedSalesPage from "@/pages/verified-sales";
import Dashboard from "@/pages/dashboard";
import ScoutsView from "@/pages/scouts-view";
import GrowthQuality from "@/pages/growth-quality";
import MarketingEfficiency from "@/pages/marketing-efficiency";
import NewMarketing from "@/pages/new-marketing";
import OriginalMarketingEfficiency from "@/pages/marketing-efficiency-original";
import Opportunities from "@/pages/opportunities";
import PlanPage from "@/pages/plan";
import NewProfit from "@/pages/new-profit-connected";
import CashControl from "@/pages/cash-control";
import NewCashControl from "@/pages/new-cash-control";
import Settings from "@/pages/settings";
import Upgrade from "@/pages/upgrade";
import ScenarioLab from "@/pages/scenario-lab";
import CfoAlerts from "@/pages/cfo-alerts";
import XeroCallback from "@/pages/xero-callback";
import V11Preview from "./v11-preview";

const PrivateCashCommentary=((import.meta.env.DEV&&import.meta.env.VITE_CASH_INSIGHT_PREVIEW==='true'&&cashReviewTimeActive())||hostedCashReviewEnabled(window.location.hostname))?lazy(()=>import('./pages/private-cash-commentary')):null;

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
    }
  }
});

import SupportedLivePage from "./pages/v11/supported-live-page";
import HistoryLivePage from "./pages/v11/HistoryLivePage";

function ContextRedirect({ to }: { to: string }) {
  return <Redirect to={contextPreservingRedirect(to, window.location.search, window.location.hash)} />;
}

function MerchantRouter() {
  return (
    <Switch>
      {PrivateCashCommentary&&<Route path="/private/cash-commentary"><Suspense fallback={<p role="status">Loading private preview…</p>}><PrivateCashCommentary/></Suspense></Route>}
      <Route path="/supported-v11/history" component={HistoryLivePage} />
      <Route path="/supported-v11/scout" component={() => <SupportedLivePage section="scout" />} />
      <Route path="/supported-v11/profit" component={() => <SupportedLivePage section="profit" />} />
      <Route path="/v11/:section" component={() => <V11Preview />} />
      <Route path="/v11"><ContextRedirect to="/v11/scout" /></Route>
      {import.meta.env.DEV && <Route path="/verified-sales" component={VerifiedSalesPage} />}
      <Route path="/financial-review" component={FinancialReviewPage} />
      <Route path="/dashboard" component={ScoutsView} />
      <Route path="/scouts-view"><ContextRedirect to="/dashboard" /></Route>
      <Route path="/cfo-briefing-original" component={Dashboard} />
      <Route path="/dashboard/transactions" component={Dashboard} /> {/* Map to dashboard for now */}
      <Route path="/margin-analysis"><ContextRedirect to="/profit-engine"/></Route>
      <Route path="/growth-quality" component={GrowthQuality} />
      <Route path="/marketing-efficiency-original" component={OriginalMarketingEfficiency} />
      <Route path="/marketing-efficiency" component={MarketingEfficiency} />
      <Route path="/new-marketing" component={NewMarketing} />
      <Route path="/plan" component={PlanPage} />
      <Route path="/opportunities"><ContextRedirect to="/plan?tab=opportunities" /></Route>
      <Route path="/profit-opportunities"><ContextRedirect to="/plan?tab=opportunities" /></Route>
      <Route path="/opportunity-finder-original" component={Opportunities} />
      <Route path="/profit-engine" component={()=><NewProfit/>} />
      <Route path="/new-profit"><ContextRedirect to="/profit-engine"/></Route>
      <Route path="/new-cash-control" component={() => <NewCashControl />} />
      <Route path="/cash-control" component={CashControl} />
      <Route path="/pricing-optimisation"><ContextRedirect to="/profit-engine"/></Route>
      <Route path="/scenario-lab"><ContextRedirect to="/plan?tab=planner&legacy=1" /></Route>
      <Route path="/scenario-planner-original" component={ScenarioLab} />
      <Route path="/monitoring" component={CfoAlerts} />
      <Route path="/cfo-alerts" component={CfoAlerts} />
      <Route path="/settings" component={Settings} />
      <Route path="/help" component={Help} />
      <Route path="/upgrade" component={Upgrade} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <TooltipProvider>
          <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
            <Switch>
              <Route path="/" component={Landing} />
              <Route path="/login" component={Login} />
              <Route path="/signup" component={Signup} />
              <Route path="/xero/callback" component={XeroCallback} />
              <Route>
                <StoreAccessGate>
                  <TimelineProvider>
                    <AiCfoProvider><MerchantRouter /><AiCfoDrawer /></AiCfoProvider>
                  </TimelineProvider>
                </StoreAccessGate>
              </Route>
            </Switch>
          </WouterRouter>
          <Toaster />
        </TooltipProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}
export default App;
