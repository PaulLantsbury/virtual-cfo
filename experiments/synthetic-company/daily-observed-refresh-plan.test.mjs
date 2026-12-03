import test from 'node:test';import assert from 'node:assert/strict';
import {prepareDailyObservedSupplement,aggregateDailyObservedSupplement} from './daily-observed-supplement.mjs';
import {prepareObservedRefreshMaterial} from './daily-observed-refresh-plan.mjs';
import {profitEvidenceDigest as digest} from '../financial-v1/profit-evidence-reader.mjs';
const now=new Date('2026-12-03T12:00:00.000Z'),pin={storeId:'d7500000-0000-4000-8000-000000000009',edition:'synthetic-history-v2-2026-11',sourceGeneration:'1',throughDay:'2026-11-29'};
const prior=prepareDailyObservedSupplement({pin,observedAt:'2026-11-30T11:20:50.343Z'},{now}),review={pin,bodyHash:prior.bodyHash};
const checkpoint={storeId:pin.storeId,edition:pin.edition,sourceGeneration:'1320',preparedGeneration:'1320',throughDay:'2026-12-02',programmeCeiling:'2026-12-19',corrections:0,invalidations:0};
const material=prepareObservedRefreshMaterial(prior.body,review,checkpoint,{observedAt:now.toISOString(),now});
test('one bounded material adds Nov30 and Dec1–2 without rewriting the accepted prefix or inventing profit',()=>{
 assert.equal(material.newDays,3);assert.equal(material.newFrom,'2026-11-30');assert.equal(material.newTo,'2026-12-02');assert.equal(material.remoteApplied,false);assert.equal(material.publicationAllowed,false);assert.equal(material.readerPromotionAllowed,false);
 assert.deepEqual(material.plan.body.days.slice(0,29),prior.body.days);assert.equal(material.plan.body.days.length,32);
 const nov=aggregateDailyObservedSupplement(material.plan.body,material.pin,{from:'2026-11-01',to:'2026-11-30'},{now});
 const dec=aggregateDailyObservedSupplement(material.plan.body,material.pin,{from:'2026-12-01',to:'2026-12-02'},{now});
 assert.equal(nov.cash.closingBankPence,dec.cash.openingBankPence);assert.equal(nov.coverage.financialCosts,'not-asserted');assert.equal('profit' in nov,false);
 assert.throws(()=>aggregateDailyObservedSupplement(material.plan.body,material.pin,{from:'2026-12-01',to:'2026-12-03'},{now}));
});
test('stale or mismatched financial preparation and changed source authority stop material preparation',()=>{
 for(const change of [{preparedGeneration:'942'},{sourceGeneration:'0'},{sourceGeneration:'1',preparedGeneration:'1'},{programmeCeiling:'2027-03-19'},{throughDay:'2026-12-20'},{corrections:1},{invalidations:1},{throughDay:'2026-11-28'}])assert.throws(()=>prepareObservedRefreshMaterial(prior.body,review,{...checkpoint,...change},{observedAt:now.toISOString(),now}));
 const forged=structuredClone(prior.body);forged.days[0].cash.closingBankPence++;assert.throws(()=>prepareObservedRefreshMaterial(forged,review,checkpoint,{observedAt:now.toISOString(),now}));
 const altered=structuredClone(prior.body);altered.days[0].revenue.netProductSales++;altered.days[0].revenue.guest++;
 assert.throws(()=>prepareObservedRefreshMaterial(altered,{pin,bodyHash:digest(altered)},checkpoint,{observedAt:now.toISOString(),now}),/prefix changed/);
});
test('already-covered horizon is a no-write no-op and the current London day is never materialized',()=>{
 assert.deepEqual(prepareObservedRefreshMaterial(prior.body,review,{...checkpoint,throughDay:pin.throughDay},{observedAt:now.toISOString(),now}),{state:'unchanged',remoteApplied:false,bodyHash:review.bodyHash,throughDay:pin.throughDay,newDays:0});
 assert.throws(()=>prepareObservedRefreshMaterial(prior.body,review,{...checkpoint,throughDay:'2026-12-03'},{observedAt:now.toISOString(),now}));
});
