import test from 'node:test';
import assert from 'node:assert/strict';
import {cashConversion,cashInvestigations,matchedCashPoint} from './cashPageModel.ts';
test('conversion uses actual same-period flows and refuses nonpositive/unknown denominators',()=>{
 assert.deepEqual(cashConversion(10000,3900),{gap:6100,gapShare:.61,conversion:.39});
 for(const p of [0,-100,null])assert.equal(cashConversion(p,100).conversion,null);
 assert.equal(cashConversion(100,-20).conversion,-.2);assert.equal(cashConversion(100,200).gap,-100);
 assert.equal(cashConversion(100,null).gap,null);assert.equal(cashConversion(Number.MAX_SAFE_INTEGER,-Number.MAX_SAFE_INTEGER).gap,null);
});
test('rank at most three real absorbing categories, no fabricated overdue or failed payout',()=>{
 const actions=cashInvestigations({workingCapital:{stock:-2400,debtors:-500,providerSettlements:-300,supplierCredit:1200,other:-153}});
 assert.deepEqual(actions.map(a=>a.key),['stock','debtors','providerSettlements']);assert.ok(actions.every(a=>a.link.startsWith('#cash-')));
 assert.deepEqual(cashInvestigations(null),[]);assert.deepEqual(cashInvestigations({workingCapital:{stock:0,debtors:10}}),[]);
});
test('monthly operating cash matches business, currency, actual dates and financial version',()=>{
 const selection={storeId:'A',currency:'GBP',timezone:'Europe/London',period:{from:'2026-09-01',to:'2026-09-30'},versionId:'current'};
 const month={selection},cash={cash:{scope:{storeId:'A',currency:'GBP',timezone:'Europe/London',from:'2026-09-01',to:'2026-09-30'},operatingCash:0},financialVersionId:'current'};
 assert.equal(matchedCashPoint(month,[cash]),0);
 for(const patch of [{storeId:'B'},{currency:'USD'},{from:'2026-08-01'},{to:'2026-09-29'},{timezone:'UTC'}])assert.equal(matchedCashPoint(month,[{...cash,cash:{...cash.cash,scope:{...cash.cash.scope,...patch}}}]),null);
 assert.equal(matchedCashPoint(month,[{...cash,financialVersionId:'replaced'}]),null);
});
