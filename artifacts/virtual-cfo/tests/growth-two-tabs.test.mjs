import test from 'node:test';
import assert from 'node:assert/strict';
import {conversionLevers,percentagePoints,growthPageTab,growthTabUrl,conversionFinancial,acquisitionMetrics,acquisitionMovement,funnelMetrics,usableComparison,paidPopulation} from '../src/lib/marketing/two-tab-model.ts';
import {reviewedBrowserMonth} from './reviewed-pages.test-fixture.ts';
import {linkedMarketingMetrics} from '../src/lib/marketing/linked-model.ts';
import {acquisitionView,acquisitionFinancialContext} from '../src/lib/marketing/acquisition-evidence.ts';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} vs ${b}`);
const fixture=reviewedBrowserMonth('2025-03-01',2),m=fixture.month;
const input={orders:m.originalOrders,originalProductSales:m.originalProductSales,netProductSales:m.amounts.netProductSales,grossProfit:m.amounts.grossProfit,beforeMarketing:linkedMarketingMetrics(m).beforeAds};
test('all old route aliases select one of exactly two tabs and explicit URL tab wins',()=>{
 for(const path of ['/new-marketing','/marketing-efficiency','/marketing-efficiency-original'])assert.equal(growthPageTab(path,''),'acquisition');
 assert.equal(growthPageTab('/growth-quality',''),'conversion');
 for(const old of ['retention','basket','conversion'])assert.equal(growthPageTab('/new-marketing',`?tab=${old}`),'conversion');
 assert.equal(growthPageTab('/growth-quality','?tab=acquisition'),'acquisition');
});
test('tab switching preserves route, exact date/version/store preferences and hash',()=>{
 const href='http://localhost/growth-quality?reviewStore=s&reviewFrom=2025-03-01&reviewTo=2025-03-31&reviewVersion=v&compareVersion=p&tab=retention#growth-evidence';
 const url=new URL(growthTabUrl(href,'acquisition'),'http://localhost');
 assert.equal(url.pathname,'/growth-quality');assert.equal(url.hash,'#growth-evidence');assert.equal(url.searchParams.get('reviewVersion'),'v');assert.equal(url.searchParams.get('reviewStore'),'s');assert.equal(url.searchParams.get('reviewFrom'),'2025-03-01');assert.equal(url.searchParams.get('compareVersion'),'p');assert.equal(url.searchParams.get('tab'),'acquisition');
});
test('checked original-format financial source produces agreed flow, not pre-refund AOV times orders',()=>{
 const f=conversionFinancial(input,false);assert.equal(f.sales,9000);assert.equal(f.productCosts,4500);assert.equal(f.grossProfit,4500);assert.equal(f.netVariable,500);assert.equal(f.beforeMarketing,4000);
 assert.equal(f.sales-f.productCosts-f.netVariable,f.beforeMarketing);near(f.aov,10000/12);assert.notEqual(f.aov*f.orders,f.sales);
});
test('per-order flows use each period own eligible count while AOV and counts remain unchanged',()=>{
 const a=conversionFinancial(input,true),b=conversionFinancial({...input,orders:20},true);
 near(a.beforeMarketing,4000/12);near(b.beforeMarketing,200);assert.equal(a.orders,12);near(a.aov,10000/12);
});
test('zero orders or missing costs stay unavailable without losing supported sales',()=>{
 const zero=conversionFinancial({...input,orders:0},true);assert.equal(zero.sales,null);assert.equal(zero.aov,null);assert.equal(zero.orders,0);
 const gap=conversionFinancial({...input,grossProfit:null,beforeMarketing:null},false);assert.equal(gap.sales,9000);assert.equal(gap.grossProfit,null);assert.equal(gap.productCosts,null);assert.equal(gap.netVariable,null);assert.equal(gap.beforeMarketing,null);
 assert.ok(Object.values(conversionFinancial(null,false)).every(v=>v===null));
});
test('net fulfilment costs include shipping exactly once and may be negative',()=>{
 const f=conversionFinancial({...input,beforeMarketing:4700},false);assert.equal(f.netVariable,-200);assert.equal(f.sales-f.productCosts-f.netVariable,4700);
});
test('real validated supplement keeps CAC/first-order POAS on paid first population',()=>{
 const checked=acquisitionView(fixture.acquisition,acquisitionFinancialContext(m));assert.ok(checked);
 const paid=paidPopulation(checked),a=acquisitionMetrics(paid);assert.equal(a.customers,4);assert.equal(a.cac,50);assert.equal(a.firstContribution,500);assert.equal(a.poas,10);assert.equal(a.after,1800);assert.notEqual(a.cac,200/m.originalOrders);
});
test('unmatched first-order population or spend never borrows blended contribution',()=>{
 const a=structuredClone(fixture.acquisition);a.economics.first.customers=3;
 assert.equal(paidPopulation(a).before,null);a.economics.first.customers=4;a.economics.first.acquisitionSpend=300;assert.equal(paidPopulation(a).before,null);
 assert.equal(acquisitionMetrics(paidPopulation(a)).cac,50);assert.equal(acquisitionMetrics(paidPopulation(a)).poas,null);assert.equal(acquisitionMetrics(null).after,null);
});
test('paid pool volume/margin/CAC bridge reconciles exact approved worked example',()=>{
 const p={customers:2500,spend:9000000,before:6500000},a={customers:2700,spend:9180000,before:7560000};
 const x=acquisitionMovement(a,p);assert.equal(x.volume,-200000);assert.equal(x.contribution,540000);assert.equal(x.cac,540000);assert.equal(x.total,880000);near(x.volume+x.contribution+x.cac,x.total);
 assert.equal(acquisitionMovement(a,null),null);
});
test('funnel uses purchasing sessions rather than financial orders and stage-specific denominators',()=>{
 const f=funnelMetrics({sessions:100000,cartSessions:6000,checkoutSessions:5000,purchasingSessions:2400,orders:2700});
 assert.equal(f.conversion,.024);assert.equal(f.cart,.06);near(f.checkout,5/6);assert.equal(f.completion,.48);
 assert.ok(Object.values(funnelMetrics(null)).every(v=>v===null));assert.equal(funnelMetrics({sessions:0,cartSessions:0,checkoutSessions:0,purchasingSessions:0,orders:0}).conversion,null);
});
const scope=(store,from,to)=>({selection:{storeId:store,currency:'GBP',timezone:'Europe/London',period:{from,to}}});
const current=scope('a','2025-03-01','2025-03-31'),prior=scope('a','2025-02-01','2025-02-28'),ready={loading:false,error:null};
test('date/store/currency/loading/error comparisons fail closed rather than display stale prior values',()=>{
 assert.equal(usableComparison(current,prior,ready,ready),true);
 for(const bad of [null,scope('b','2025-02-01','2025-02-28'),scope('a','2025-03-01','2025-03-31'),{selection:{...prior.selection,currency:'USD'}}])assert.equal(usableComparison(current,bad,ready,ready),false);
 assert.equal(usableComparison(current,prior,{loading:true,error:null},ready),false);assert.equal(usableComparison(current,prior,ready,{loading:false,error:'invalidated'}),false);
});

test('conversion rate movement is labelled in percentage points without a percent sign',()=>{assert.equal(percentagePoints(.0018),'0.18 pp');assert.equal(percentagePoints(-.01),'-1.00 pp');});

const leverFinancial={orders:2700,originalProductSales:14040000,netProductSales:14040000,grossProfit:8640000,beforeMarketing:7560000};
const leverActivity={sessions:100000,cartSessions:6000,checkoutSessions:5000,purchasingSessions:2400,orders:2700};
const leverAssumptions={basketPoints:.5,completionPoints:1,aovPence:100,incrementalMargin:28/52};
test('G9 three distinct conditional levers reconcile approved illustration without mixing sales/contribution',()=>{
 const r=conversionLevers(leverFinancial,leverActivity,true,leverAssumptions);
 near(r.basket.purchasingSessions,200);near(r.basket.orders,225);near(r.basket.sales,1170000);near(r.basket.contribution,630000);
 near(r.completion.purchasingSessions,50);near(r.completion.orders,56.25);near(r.completion.contribution,157500);
 assert.equal(r.aov.orders,0);assert.equal(r.aov.sales,270000);near(r.aov.contribution,270000*28/52);
 assert.equal(r.ordersPerPurchasingSession,1.125);assert.equal(r.contributionPerOrder,2800);
});
test('G9 missing/malformed/zero/cross-population data never receives assumed rates or zero effects',()=>{
 for(const [f,a,matched] of [[null,leverActivity,true],[leverFinancial,null,true],[leverFinancial,leverActivity,false],[{...leverFinancial,beforeMarketing:null},leverActivity,true],[{...leverFinancial,beforeMarketing:0},leverActivity,true],[leverFinancial,{...leverActivity,purchasingSessions:0},true],[leverFinancial,{...leverActivity,orders:2701},true],[leverFinancial,{...leverActivity,checkoutSessions:7000},true],[leverFinancial,{...leverActivity,sessions:NaN},true]]){
  const r=conversionLevers(f,a,matched,leverAssumptions);assert.ok(r.reason);assert.equal(r.basket,null);assert.equal(r.completion,null);if(f)assert.ok(r.aov);else assert.equal(r.aov,null);
 }
});
test('G9 editable assumptions respect rate ceilings and margin/value bounds without clamping',()=>{
 for(const n of [NaN,-.5,0,101])assert.equal(conversionLevers(leverFinancial,leverActivity,true,{...leverAssumptions,basketPoints:n}).basket,null);
 assert.equal(conversionLevers(leverFinancial,leverActivity,true,{...leverAssumptions,completionPoints:53}).completion,null);
 assert.equal(conversionLevers(leverFinancial,leverActivity,true,{...leverAssumptions,incrementalMargin:1.1}).aov,null);
 assert.equal(conversionLevers(leverFinancial,leverActivity,true,{...leverAssumptions,incrementalMargin:NaN}).aov,null);
 assert.equal(conversionLevers(leverFinancial,leverActivity,true,{...leverAssumptions,aovPence:100001}).aov,null);
 assert.equal(conversionLevers(leverFinancial,leverActivity,true,{...leverAssumptions,incrementalMargin:0}).aov.contribution,0);
 const changed=conversionLevers(leverFinancial,leverActivity,true,{...leverAssumptions,basketPoints:1});near(changed.basket.orders,450);
});

test('G9 AOV uses its financial baseline and explicit margin independently of missing funnel or measured contribution',()=>{
 for(const f of [leverFinancial,{...leverFinancial,beforeMarketing:null},{...leverFinancial,beforeMarketing:0}]){
  const r=conversionLevers(f,null,false,leverAssumptions);assert.equal(r.basket,null);assert.equal(r.completion,null);assert.ok(r.basketReason);assert.equal(r.aovReason,null);assert.equal(r.aov.sales,270000);near(r.aov.contribution,270000*28/52);
 }
 for(const f of [null,{...leverFinancial,orders:0},{...leverFinancial,orders:NaN},{...leverFinancial,originalProductSales:null}])assert.equal(conversionLevers(f,null,false,leverAssumptions).aov,null);
});
