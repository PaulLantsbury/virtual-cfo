import assert from 'node:assert/strict';
import test from 'node:test';
const load=p=>import(new URL('../../'+p,import.meta.url));
const {createHistoryRehearsal,importHistory}=await load('experiments/synthetic-company/history-rehearsal.mjs');
const {createHistoryService}=await load('experiments/synthetic-company/history-reader.mjs');
const {HISTORY_EDITION}=await load('experiments/synthetic-company/history-context.mjs');
const {generate}=await load('experiments/synthetic-company/generator.mjs');
const {compileSupplementalPlan}=await load('experiments/synthetic-company/supplemental-plan.mjs');
const {composeReviewedRange}=await load('artifacts/virtual-cfo/src/lib/reporting-range/composition.ts');
const {composeCashRange}=await load('artifacts/virtual-cfo/src/lib/reporting-range/supplements.ts');
const now=()=>new Date('2026-11-29T10:00:00Z');
test('actual serialized cash summaries compose late-history weekly and Custom cash against the independent bank journal', {timeout:300000},async()=>{
const h=await createHistoryRehearsal({withLoadedJanuary:false,now});
try {
 await importHistory(h,{from:'2024-11-01',asOf:'2026-11-05'});
 const auth={auth:{getUser:async()=>({data:{user:{id:h.reviewerId,is_anonymous:false}}})}};
 const service=createHistoryService(h.db,auth,{now});
 const listing=await service.available({storeId:h.storeId,currency:'GBP'},'Bearer fictional');

 const all=listing.months.map(({from,to,versionId})=>({from,to,versionId}));
 const versions=all.filter(m=>m.from>='2026-09-01'&&m.from<='2026-10-01');
 const reports=await Promise.all(versions.map(m=>service.read({storeId:h.storeId,currency:'GBP',from:m.from,to:m.to},'Bearer fictional',{edition:HISTORY_EDITION,versionId:m.versionId})));

 const cashFixture=generate({from:'2024-11-01',asOf:'2026-11-05'});
 const plan=compileSupplementalPlan({financialReports:reports,cashFixture,observedAt:'2026-11-29T10:00:00Z'},{kinds:['cash'],now:now()});
 const supplements=plan.records.map(r=>({state:'supported',snapshotId:r.snapshot_id,...r.body}));

 const checks=[];
 for(const [from,to] of [['2026-09-28','2026-10-04'],['2026-09-01','2026-10-31'],['2026-10-05','2026-10-11'],['2026-09-29','2026-10-03']]){
  const chosen=versions.filter(m=>m.to>=from&&m.from<=to);
  const raw=await service.range({storeId:h.storeId,currency:'GBP',from,to},'Bearer fictional',{edition:HISTORY_EDITION,versions:chosen});
  assert.equal(raw.state,'supported');
  const expected={storeId:h.storeId,currency:'GBP',timezone:'Europe/London',edition:HISTORY_EDITION,anchor:raw.metadata.anchor,period:{from,to},versions:chosen};
  const financial=composeReviewedRange(JSON.parse(JSON.stringify(raw)),expected);assert.ok(financial);
  const selected=supplements.filter(s=>s.scope.to>=from&&s.scope.from<=to);
  const point=await composeCashRange(financial.range.months,selected,financial);
  const events=cashFixture.events.filter(e=>e.date>=from&&e.date<=to&&e.kind!=='opening');
  const bankDelta=events.flatMap(e=>e.postings).filter(p=>p.account==='bank').reduce((n,p)=>n+p.amount,0);
  assert.ok(point,'Real compiler serialization must support '+from+'–'+to);
  if(point){const closing=cashFixture.events.filter(e=>e.date<=to).flatMap(e=>e.postings).filter(p=>p.account==='bank').reduce((n,p)=>n+p.amount,0);assert.equal(point.cash.closingBankCash,closing);assert.equal(point.cash.bankMovement,bankDelta);assert.equal(point.cash.operatingCash,bankDelta);assert.equal(point.cash.openingBankCash+bankDelta,point.cash.closingBankCash);assert.equal(point.evidence.ebitda+(point.evidence.allocatedToDatedEbitdaAdjustment??0)+Object.values(point.evidence.workingCapital).reduce((n,v)=>n+v,0),bankDelta);}
  checks.push({from,to,accepted:!!point,actualBankDeltaPence:bankDelta,financialEbitdaPence:financial.amounts.ebitda,closingBankPence:point?.cash.closingBankCash??null,serializedSourceKeys:Object.keys(selected[0].payload.source)});
 }
 console.log(JSON.stringify({checks},null,2));
 assert.ok(checks.every(c=>c.accepted));
} finally {await h.db.close();}

});
