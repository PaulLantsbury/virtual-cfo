/** Presentation arithmetic only; inputs come from the existing reviewed readers. */
export type GrowthTab = 'acquisition' | 'conversion';
export function growthPageTab(path: string, search: string): GrowthTab {
 const tab = new URLSearchParams(search).get('tab');
 if (tab === 'conversion' || tab === 'basket' || tab === 'retention') return 'conversion';
 if (tab === 'acquisition' || tab === 'performance') return 'acquisition';
 return path === '/growth-quality' ? 'conversion' : 'acquisition';
}
export function growthTabUrl(href: string, tab: GrowthTab) {
 const url = new URL(href); url.searchParams.set('tab', tab); return url.pathname + url.search + url.hash;
}
export const ratio = (n: number | null, d: number | null) => n !== null && d !== null && Number.isFinite(n) && Number.isFinite(d) && d > 0 ? n / d : null;
export type Financial = {orders:number; originalProductSales:number; netProductSales:number|null; grossProfit:number|null; beforeMarketing:number|null};
export type Activity = {sessions:number;cartSessions:number;checkoutSessions:number;purchasingSessions:number;orders:number};
export type Paid = {customers:number|null;spend:number|null;before:number|null};
export function conversionFinancial(f: Financial | null, perOrder: boolean) {
 const amount = (v:number|null) => perOrder ? ratio(v, f?.orders ?? null) : v;
 const sales = f?.netProductSales ?? null, gross = f?.grossProfit ?? null, before = f?.beforeMarketing ?? null;
 return {orders:f?.orders ?? null, aov:ratio(f?.originalProductSales ?? null,f?.orders ?? null),
  sales:amount(sales), productCosts:amount(sales !== null && gross !== null ? sales-gross : null),
  grossProfit:amount(gross), netVariable:amount(gross !== null && before !== null ? gross-before : null), beforeMarketing:amount(before)};
}
export function acquisitionMetrics(p: Paid | null) {
 const customers=p?.customers ?? null,spend=p?.spend ?? null,before=p?.before ?? null;
 return {customers,spend,before,cac:ratio(spend,customers),firstContribution:ratio(before,customers),
  after:before !== null && spend !== null ? before-spend : null,afterPerCustomer:ratio(before !== null && spend !== null ? before-spend : null,customers),poas:ratio(before,spend)};
}
export function acquisitionMovement(now: Paid | null, prior: Paid | null) {
 const a=acquisitionMetrics(now),b=acquisitionMetrics(prior);
 if(a.customers === null || a.firstContribution === null || a.cac === null || b.firstContribution === null || b.cac === null || b.customers === null || a.after === null || b.after === null) return null;
 return {volume:(a.customers-b.customers)*(b.firstContribution-b.cac),contribution:a.customers*(a.firstContribution-b.firstContribution),cac:a.customers*(b.cac-a.cac),total:a.after-b.after};
}
export function funnelMetrics(a: Activity | null) {
 return {conversion:ratio(a?.purchasingSessions ?? null,a?.sessions ?? null),cart:ratio(a?.cartSessions ?? null,a?.sessions ?? null),checkout:ratio(a?.checkoutSessions ?? null,a?.cartSessions ?? null),completion:ratio(a?.purchasingSessions ?? null,a?.checkoutSessions ?? null)};
}
type Scope = {selection:{storeId:string;currency:string;timezone:string;period:{from:string;to:string}}};
export function usableComparison(current:Scope|null, prior:Scope|null, currentState:{loading:boolean;error:unknown}, priorState:{loading:boolean;error:unknown}) {
 return !!current && !!prior && !currentState.loading && !currentState.error && !priorState.loading && !priorState.error &&
  current.selection.storeId === prior.selection.storeId && current.selection.currency === prior.selection.currency && current.selection.timezone === prior.selection.timezone && prior.selection.period.to < current.selection.period.from;
}

/** Reject a first-order cost pool unless it is the same paid-customer/spend population. */
export function paidPopulation(a:{coverage:{paidFirstCustomers:number|null};spend:{acquisition:number|null};economics?:{first:{acquisitionMetricsState:string;customers:number;acquisitionSpend:number;contributionBeforeMarketing:number}}}|null):Paid|null {
 if(!a)return null;
 const f=a.economics?.first;
 const matched=f?.acquisitionMetricsState==='supported'&&f.customers===a.coverage.paidFirstCustomers&&f.acquisitionSpend===a.spend.acquisition;
 return {customers:a.coverage.paidFirstCustomers,spend:a.spend.acquisition,before:matched?f.contributionBeforeMarketing:null};
}

export const percentagePoints = (difference:number) => (difference*100).toFixed(2)+' pp';
