import test from 'node:test';
import assert from 'node:assert/strict';
import {generate,summarise} from './generator.mjs';
import {RESERVED_SYNTHETIC_IDENTITY as identity} from './staging-payload.mjs';
import {HISTORY_EDITION} from './history-context.mjs';
import {prepareDailyObservedSupplement,validateDailyObservedSupplement,aggregateDailyObservedSupplement} from './daily-observed-supplement.mjs';
const now=new Date('2026-11-30T11:30:00.000Z'),observedAt=now.toISOString(),pin={storeId:identity.storeId,edition:HISTORY_EDITION,sourceGeneration:'1',throughDay:'2026-11-29'};
const plan=prepareDailyObservedSupplement({pin,observedAt},{now});
const aggregate=(from='2026-11-01',to='2026-11-29')=>aggregateDailyObservedSupplement(plan.body,pin,{from,to},{now});
test('November observed cash reconstructs prior journal and reconciles without a month-end profit claim',()=>{
 const v=aggregate();assert.equal(v.cash.openingBankPence,30163259);assert.equal(v.cash.closingBankPence,36970327);assert.equal(v.cash.operatingCashPence,6807068);assert.equal(v.cash.unsettledProviderFundsPence,1713420);assert.equal(v.cash.openingBankPence+v.cash.bankMovementPence,v.cash.closingBankPence);
 assert.deepEqual(v.coverage,{financialCosts:'not-asserted',customerEconomics:'not-asserted',cohortMaturity:'not-asserted',cashBasis:'actual-dated-synthetic-journal',analyticsBasis:'simulated-session-events'});assert.equal('profit' in v,false);assert.equal('financialVersionId' in v,false);assert.equal('identityWitnesses' in v,false);assert.ok(Object.isFrozen(v));
});
test('week stocks are endpoints and actual bank movements can be negative',()=>{
 const week=aggregate('2026-11-23','2026-11-29');assert.equal(week.cash.openingBankPence,34550387);assert.equal(week.cash.closingBankPence,36970327);assert.equal(week.cash.operatingCashPence,2419940);assert.equal(week.customers.originalOrders,611);assert.equal(week.revenue.netProductSales,2215842);assert.equal(week.spend.advertising,91000);
 assert.equal(aggregate('2026-11-05','2026-11-09').cash.operatingCashPence,-290039);assert.equal(aggregate('2026-11-29','2026-11-29').cash.closingBankPence,week.cash.closingBankPence);
});
test('customer segments, paid first denominator, advertising and simulated sessions reconcile',()=>{
 const v=aggregate(),f=generate({from:'2024-11-01',asOf:'2026-11-30'}),t=summarise(f,'2026-11-01','2026-11-29');assert.equal(v.customers.originalOrders,2508);assert.equal(v.customers.originalOrders,t.orders);assert.equal(v.revenue.netProductSales,t.netProduct);assert.equal(v.revenue.netProductSales,9080584);assert.equal(v.spend.advertising,t.marketing);assert.equal(v.spend.advertising,377000);
 const c=v.customers;assert.equal(c.identifiedFirstOrders+c.identifiedRepeatOrders+c.guestOrders+c.unknownOrders,c.originalOrders);assert.ok(c.paidFirstCustomers<=c.identifiedFirstOrders);assert.ok(c.identifiedCustomers<c.identifiedFirstOrders+c.identifiedRepeatOrders);assert.ok(c.uniqueReturningCustomers<=c.identifiedRepeatOrders);assert.equal(v.spend.acquisition+v.spend.retention+v.spend.unallocated,v.spend.advertising);assert.equal(v.analytics.orders,c.originalOrders);assert.ok(v.analytics.sessions>=v.analytics.cartSessions&&v.analytics.cartSessions>=v.analytics.checkoutSessions&&v.analytics.checkoutSessions>=v.analytics.purchasingSessions);assert.ok(v.analytics.purchasingSessions<=v.analytics.orders);
});
test('range customer counts deduplicate identities rather than sum daily unique customers',()=>{
 const expected=new Set(plan.body.days.flatMap(d=>d.identityWitnesses.map(w=>w.customerId))).size;assert.equal(aggregate().customers.identifiedCustomers,expected);
 const summed=plan.body.days.reduce((n,d)=>n+new Set(d.identityWitnesses.map(w=>w.customerId)).size,0);assert.ok(expected<summed);
});
test('day sequence, stock continuity, partitions, future dates and unproven financial claims fail closed',()=>{
 const mutations=[b=>b.days.splice(3,1),b=>b.days.reverse(),b=>b.days[1].cash.openingBankPence++,b=>b.days[0].customers.guestOrders++,b=>b.days[0].spend.unallocated++,b=>b.days[0].revenue.unknown++,b=>b.days[0].analytics.orders++,b=>b.coverage.financialCosts='complete',b=>b.coverage.customerEconomics='complete',b=>b.profit={ebitda:0},b=>b.observedAt='2026-12-01T00:00:00.000Z',b=>b.days[0].cash.bankMovementPence=1.25,b=>b.days[0].cash.unsettledProviderFundsPence=-1,b=>b.days[0].identityWitnesses[0].customerId='real-customer'];
 for(const change of mutations){const body=structuredClone(plan.body);change(body);assert.equal(validateDailyObservedSupplement(body,pin,{now}),false);}
});
test('stale generation, shifted horizon, wrong company and unsupported dates cannot read',()=>{
 assert.equal(validateDailyObservedSupplement(plan.body,pin,{now:new Date('invalid')}),false);
 for(const changed of [{...pin,sourceGeneration:'2'},{...pin,throughDay:'2026-11-28'},{...pin,storeId:'d7500000-0000-4000-8000-000000000004'}])assert.equal(validateDailyObservedSupplement(plan.body,changed,{now}),false);
 for(const range of [{from:'2026-10-31',to:'2026-11-29'},{from:'2026-11-01',to:'2026-11-30'},{from:'2026-11-03',to:'2026-11-02'}])assert.throws(()=>aggregateDailyObservedSupplement(plan.body,pin,range,{now}));
});
test('compiler rejects observation-day/future coverage and any unreviewed company or ceiling extension',()=>{
 for(const changed of [{...pin,throughDay:'2026-11-30'},{...pin,throughDay:'2026-12-20'},{...pin,sourceGeneration:'0'},{...pin,sourceGeneration:1},{...pin,storeId:'d7500000-0000-4000-8000-000000000004'}])assert.throws(()=>prepareDailyObservedSupplement({pin:changed,observedAt},{now}));
 assert.equal(plan.body.days.length,29);assert.equal(plan.state,'prepared-only');assert.ok(Object.isFrozen(plan.body));
});
