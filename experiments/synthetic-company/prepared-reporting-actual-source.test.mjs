import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {createHistoryRehearsal,importHistory,invalidateHistoryMonth} from './history-rehearsal.mjs';
import {createHistoryService} from './history-reader.mjs';
import {createHistoryCorrectionService} from './history-corrections.mjs';
import {createSupplementalService} from './supplemental-reader.mjs';
import {compileSupplementalPlan} from './supplemental-plan.mjs';
import {buildAcquisitionSource} from './acquisition-source.mjs';
import {generate} from './generator.mjs';
import {HISTORY_EDITION} from './history-context.mjs';
import {profitEvidenceDigest as digest} from '../financial-v1/profit-evidence-reader.mjs';
import {validateAcquisitionPayload} from './supplemental-validators.mjs';
import {composeHistoryMonth} from '../../artifacts/virtual-cfo/src/lib/v11/history-composition.ts';
import {composeReviewedRange} from '../../artifacts/virtual-cfo/src/lib/reporting-range/composition.ts';
import {reportingFinancialBuckets} from '../../artifacts/virtual-cfo/src/lib/reporting-range/buckets.ts';
import {composeCashRange} from '../../artifacts/virtual-cfo/src/lib/reporting-range/supplements.ts';
import {reviewedPlanBaseline} from '../../artifacts/virtual-cfo/src/lib/planning/reviewed-plan-baseline.ts';
import {projectFuture,futureDefaults} from '../../artifacts/virtual-cfo/src/lib/planning/future-plan.ts';

const now=()=>new Date('2026-11-29T12:00:00.000Z');
const json=x=>JSON.parse(JSON.stringify(x));
const auth=id=>({auth:{getUser:async()=>({data:{user:{id,is_anonymous:false}}})}});
const token='Bearer fictional';
const rawSource=/\bFROM\s+finance_history_v2\.(events|orders|refunds|lines|returns)\b/i;

// One real two-year disposable source set, canonical before vs prepared after.
// No hosted/provider/network calls and no writes outside the disposable database.
test('actual two-year prepared reporting preserves page contracts and removes raw reconstruction',{timeout:300000},async()=>{
 const h=await createHistoryRehearsal({withLoadedJanuary:false,now});
 try{
  await importHistory(h,{from:'2024-11-01',asOf:'2026-11-05'});
  const identity={storeId:h.storeId,currency:'GBP'};
  const canonical=createHistoryService(h.db,auth(h.reviewerId),{now});
  const listing=await canonical.available(identity,token);
  const versions=listing.months.map(({from,to,versionId})=>({from,to,versionId}));
  assert.equal(versions.length,24);
  const reports=[];
  for(const m of versions)reports.push(await canonical.read({...identity,from:m.from,to:m.to},token,{edition:HISTORY_EDITION,versionId:m.versionId}));
  assert.ok(reports.every(r=>r.state==='supported'));
  const cashFixture=generate({from:'2024-11-01',asOf:'2026-11-05'});
  const supplemental=compileSupplementalPlan({financialReports:reports,cashFixture,acquisitionSource:buildAcquisitionSource(generate({from:'2024-01-01',asOf:'2026-11-05'})),observedAt:now().toISOString()},{includeEconomics:true,now:now()});
  await h.db.exec(await readFile(new URL('./supplemental-schema.sql',import.meta.url),'utf8'));
  for(const row of supplemental.records)await h.db.query('INSERT INTO finance_review_supplement_v1.snapshots SELECT * FROM jsonb_populate_record(NULL::finance_review_supplement_v1.snapshots,$1::jsonb)',[JSON.stringify(row)]);
  const acquisition=createSupplementalService(h.db,auth(h.reviewerId),{now,validators:{acquisition:validateAcquisitionPayload}});
  const ranges=[['2026-10-01','2026-10-31'],['2026-09-28','2026-10-04'],['2026-09-29','2026-10-03'],['2026-08-01','2026-10-31']];
  const rangeBefore=[];
  for(const [from,to] of ranges){
   const chosen=versions.filter(m=>m.to>=from&&m.from<=to);
   const response=await canonical.range({...identity,from,to},token,{edition:HISTORY_EDITION,versions:chosen});assert.equal(response.state,'supported');
   rangeBefore.push(response);
  }
  const planBefore=[];
  for(const from of ['2026-07-01','2026-08-01']){
   const chosen=versions.filter(m=>m.from>=from).slice(0,3);
   planBefore.push(await acquisition.readPlan(identity,token,chosen));
   assert.ok(planBefore.at(-1).months.every(m=>m.result.state==='supported'));
  }
  const analysisBefore=[];
  for(const r of reports.filter(r=>r.scope.from>='2026-09-01'))analysisBefore.push(await canonical.analyze(r.scope,token,{edition:HISTORY_EDITION,versionId:r.versionId}));
  await h.db.exec(await readFile(new URL('./prepared-reporting-schema.sql',import.meta.url),'utf8'));
  const {refreshPreparedReporting}=await import('./prepared-reporting-refresh.mjs');
  const refresh=await refreshPreparedReporting(h.db,identity,{now});
  assert.ok(['published','unchanged'].includes(refresh.state));
  let sql=[];
  const db={transaction:fn=>h.db.transaction(tx=>fn({exec:async(...args)=>{sql.push(args[0]);return tx.exec(...args);},query:async(...args)=>{sql.push(args[0]);return tx.query(...args);}}))};
  const fast=createHistoryService(db,auth(h.reviewerId),{now,preparedReporting:true});
  const fastAcquisition=createSupplementalService(db,auth(h.reviewerId),{now,validators:{acquisition:validateAcquisitionPayload},preparedReporting:true});
  const observations=[];
  sql=[];assert.deepEqual(json(await fast.available(identity,token)),json(listing));assert.ok(!sql.some(q=>rawSource.test(q)));
  for(const m of versions){
   sql=[];const response=await fast.read({...identity,from:m.from,to:m.to},token,{edition:HISTORY_EDITION,versionId:m.versionId});
   assert.deepEqual(json(response),json(reports.find(r=>r.scope.from===m.from)),m.from+' prepared monthly DTO');assert.ok(!sql.some(q=>rawSource.test(q)),m.from+' cannot reconstruct raw sources');
  }
  for(const expected of analysisBefore){
   const r=reports.find(r=>r.scope.from===expected.scope.from);sql=[];
   assert.deepEqual(json(await fast.analyze(r.scope,token,{edition:HISTORY_EDITION,versionId:r.versionId})),json(expected),'Prepared analysis matches the canonical current/prior comparison');assert.ok(!sql.some(q=>rawSource.test(q)),'Analysis must not reconstruct event history');
  }
  for(let i=0;i<ranges.length;i++){
   const [from,to]=ranges[i],chosen=versions.filter(m=>m.to>=from&&m.from<=to);sql=[];const began=performance.now();
   const response=await fast.range({...identity,from,to},token,{edition:HISTORY_EDITION,versions:chosen});
   assert.deepEqual(json(response),json(rangeBefore[i]),from+'–'+to+' exact range DTO');assert.ok(!sql.some(q=>rawSource.test(q)),'Range must use prepared daily facts');
   observations.push({from,to,ms:Math.round(performance.now()-began),queries:sql.length});
   const expected={...identity,timezone:'Europe/London',edition:HISTORY_EDITION,anchor:response.metadata.anchor,period:{from,to},versions:chosen};
   const composed=composeReviewedRange(json(response),expected);assert.ok(composed,'Real response accepted by browser guard');
   for(const view of ['weekly','monthly'])for(const perOrder of [false,true])assert.ok(reportingFinancialBuckets(composed,view,perOrder));
   const cashRows=supplemental.records.filter(r=>r.kind==='cash'&&r.date_to>=from&&r.date_from<=to).map(r=>({state:'supported',snapshotId:r.snapshot_id,...r.body}));
   const cash=await composeCashRange(composed.range.months,cashRows,composed);assert.ok(cash,'Independent stored cash contracts compose');
   const entries=cashFixture.events.filter(e=>e.date<=to).flatMap(e=>e.postings).filter(p=>p.account==='bank');
   const bankDelta=cashFixture.events.filter(e=>e.date>=from&&e.date<=to&&e.kind!=='opening').flatMap(e=>e.postings).filter(p=>p.account==='bank').reduce((n,p)=>n+p.amount,0);
   assert.equal(cash.cash.closingBankCash,entries.reduce((n,p)=>n+p.amount,0));assert.equal(cash.cash.operatingCash,bankDelta);assert.equal(cash.cash.openingBankCash+bankDelta,cash.cash.closingBankCash);
  }
  for(let i=0;i<planBefore.length;i++){
   const from=i?'2026-08-01':'2026-07-01',chosen=versions.filter(m=>m.from>=from).slice(0,3);sql=[];
   const batch=await fastAcquisition.readPlan(identity,token,chosen);assert.deepEqual(json(batch),json(planBefore[i]));assert.ok(!sql.some(q=>rawSource.test(q)),'Plan must not reconstruct canonical event history');
   const entries=batch.months.map(({selection,result})=>({month:composeHistoryMonth(reports.find(r=>r.scope.from===selection.from),{...identity,timezone:'Europe/London',edition:HISTORY_EDITION,anchor:'2024-11-01',period:{from:selection.from,to:selection.to},versionId:selection.versionId}),acquisition:result.payload}));
   const baseline=reviewedPlanBaseline(entries);assert.ok(baseline);
   const projected=projectFuture(baseline.baseline30,futureDefaults(baseline.baseline30),'2026-11-29');assert.ok(projected);assert.ok(Math.abs(projected.ebitda-(i?25575.2435483871:18915.0508064516))<1e-8);
  }
  const denied=createHistoryService(db,auth('10000000-0000-4000-8000-000000000099'),{now,preparedReporting:true});sql=[];
  const october=versions.at(-1),octoberScope={...identity,from:october.from,to:october.to};
  await assert.rejects(denied.read(octoberScope,token,{edition:HISTORY_EDITION,versionId:october.versionId}),/membership/);
  assert.equal(sql.some(q=>/finance_history_v2\.|finance_review_supplement_v1\./.test(q)),false,'Denial must precede private reporting reads');
  sql=[];const stale=await fast.read(octoberScope,token,{edition:HISTORY_EDITION,versionId:'10000000-0000-4000-8000-000000000099'});assert.equal(stale.state,'unavailable');assert.ok(!sql.some(q=>rawSource.test(q)));
  // Append-only is not frozen: a new unsealed-day source must invalidate the
  // old generation even though every closed-month amount is unchanged.
  const event=(await h.db.query("SELECT * FROM finance_history_v2.events WHERE kind='expense_accrual' ORDER BY source_id LIMIT 1")).rows[0];
  const addedBody={...event.body,id:'synthetic:independent-prepared-new-event',date:'2026-11-05'};
  await h.db.query('INSERT INTO finance_history_v2.events(store_id,source_id,event_date,kind,order_ref,dependency_only,body,row_hash) VALUES($1,$2,$3::date,$4,NULL,false,$5::jsonb,$6)',[h.storeId,addedBody.id,addedBody.date,event.kind,JSON.stringify(addedBody),digest(addedBody)]);
  assert.equal((await fast.read(octoberScope,token,{edition:HISTORY_EDITION,versionId:october.versionId})).state,'unavailable','A newly appended source changes generation');
  assert.equal((await refreshPreparedReporting(h.db,identity,{now})).state,'published');
  assert.deepEqual(json(await fast.read(octoberScope,token,{edition:HISTORY_EDITION,versionId:october.versionId})),json(reports.at(-1)),'Fresh generation retains unchanged closed-month result');
  // An earlier dependency withdrawal invalidates the prepared company set even
  // though the selected October snapshot and its own revisions did not change.
  await invalidateHistoryMonth(h,{from:'2026-04-01',to:'2026-04-30',reason:'Independent prepared mature dependency withdrawal'});
  assert.equal((await fast.read(octoberScope,token,{edition:HISTORY_EDITION,versionId:october.versionId})).state,'unavailable');
  const changed=await fastAcquisition.readPlan(identity,token,versions.filter(m=>m.from>='2026-08-01').slice(0,3));assert.ok(changed.months.every(m=>m.result.state==='unavailable'));
  console.log(JSON.stringify({contract:'independent-prepared-real-source-check-v1',months:24,ranges:observations,planModelsUnchanged:true,rawHistoryReadsOnFastPath:0,hostedTimingMeasured:false}));
 }finally{await h.db.close();}
});

test('actual approved correction withdraws the old prepared generation and refresh returns the exact corrected canonical month',{timeout:60000},async()=>{
 const h=await createHistoryRehearsal({withLoadedJanuary:false,now});
 try{
  await importHistory(h,{from:'2025-01-01',asOf:'2025-03-01'});
  await h.db.exec(await readFile(new URL('./supplemental-schema.sql',import.meta.url),'utf8'));
  await h.db.exec(await readFile(new URL('./prepared-reporting-schema.sql',import.meta.url),'utf8'));
  const {refreshPreparedReporting}=await import('./prepared-reporting-refresh.mjs');
  const identity={storeId:h.storeId,currency:'GBP'},scope={...identity,from:'2025-01-01',to:'2025-01-31'};
  const canonical=createHistoryService(h.db,auth(h.reviewerId),{now}),fast=createHistoryService(h.db,auth(h.reviewerId),{now,preparedReporting:true});
  const listing=await canonical.available(identity,token),oldVersion=listing.months[0].versionId,selected={edition:HISTORY_EDITION,versionId:oldVersion};
  const before=await canonical.read(scope,token,selected);assert.equal(before.state,'supported');
  await refreshPreparedReporting(h.db,identity,{now});assert.deepEqual(json(await fast.read(scope,token,selected)),json(before));
  const event=(await h.db.query("SELECT source_id,body FROM finance_history_v2.events WHERE event_date BETWEEN '2025-01-01' AND '2025-01-31' AND kind='expense_accrual' AND body->'refs'->>'category'='software' ORDER BY source_id LIMIT 1")).rows[0];
  const correction=createHistoryCorrectionService(h,auth(h.reviewerId)),request={scope,requestKey:'10000000-0000-4000-8000-000000000088',expectedVersionId:oldVersion,eventId:event.source_id,amountPence:event.body.postings.find(p=>p.account==='expense:software').amount+1000,reason:'Independent disposable prepared software correction'};
  const proposal=await correction.prepare(request,token);await correction.review({requestKey:request.requestKey,proposalHash:proposal.proposalHash,decision:'approve',note:'Exact fictional cost delta independently reviewed'},token);
  const published=await correction.publish({requestKey:request.requestKey,proposalHash:proposal.proposalHash,expectedVersionId:oldVersion},token);
  assert.equal((await fast.read(scope,token,selected)).state,'unavailable');
  const chosen={edition:HISTORY_EDITION,versionId:published.versionId},expected=await canonical.read(scope,token,chosen);assert.equal(expected.state,'supported');assert.equal(expected.profit.ebitda,before.profit.ebitda-1000);
  await refreshPreparedReporting(h.db,identity,{now});assert.deepEqual(json(await fast.read(scope,token,chosen)),json(expected));assert.equal((await fast.read(scope,token,selected)).state,'unavailable');
 }finally{await h.db.close();}
});
