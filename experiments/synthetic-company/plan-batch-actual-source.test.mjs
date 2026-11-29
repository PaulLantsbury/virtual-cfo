import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {createHistoryRehearsal,importHistory,invalidateHistoryMonth} from './history-rehearsal.mjs';
import {createHistoryService} from './history-reader.mjs';
import {createSupplementalService} from './supplemental-reader.mjs';
import {validateAcquisitionPayload} from './supplemental-validators.mjs';
import {compileSupplementalPlan} from './supplemental-plan.mjs';
import {buildAcquisitionSource} from './acquisition-source.mjs';
import {generate} from './generator.mjs';
import {HISTORY_EDITION} from './history-context.mjs';
import {composeHistoryMonth} from '../../artifacts/virtual-cfo/src/lib/v11/history-composition.ts';
import {reviewedPlanBaseline} from '../../artifacts/virtual-cfo/src/lib/planning/reviewed-plan-baseline.ts';
import {projectFuture,futureDefaults} from '../../artifacts/virtual-cfo/src/lib/planning/future-plan.ts';

// Actual generated financial and acquisition history in a disposable local database.
// No provider, live database, model or network calls; no private receipts are written.
test('actual two-year Plan batch preserves complete models and membership/version/dependency guards',{timeout:300000},async()=>{
const now=()=>new Date('2026-11-29T12:00:00Z'),observedAt='2026-11-29T12:00:00Z';
const h=await createHistoryRehearsal({withLoadedJanuary:false,now});
const periods=[];
try{
 await importHistory(h,{from:'2024-11-01',asOf:'2026-11-05'});
 const auth={auth:{getUser:async()=>({data:{user:{id:h.reviewerId,is_anonymous:false}}})}};
 const history=createHistoryService(h.db,auth,{now});
 const listing=await history.available({storeId:h.storeId,currency:'GBP'},'Bearer fictional');
 const chosen=listing.months.filter(m=>m.from>='2026-04-01'&&m.from<='2026-10-01');
 assert.equal(chosen.length,7);
 const reports=[];
 for(const m of chosen)reports.push(await history.read({storeId:h.storeId,currency:'GBP',from:m.from,to:m.to},'Bearer fictional',{edition:HISTORY_EDITION,versionId:m.versionId}));
 assert.ok(reports.every(r=>r.state==='supported'));
 const cashFixture=generate({from:'2024-11-01',asOf:'2026-11-05'});
 const acquisitionSource=buildAcquisitionSource(generate({from:'2024-01-01',asOf:'2026-11-05'}));
 const plan=compileSupplementalPlan({financialReports:reports,cashFixture,acquisitionSource,observedAt},{kinds:['acquisition'],includeEconomics:true,now:now()});
 assert.equal(plan.records.length,7);
 await h.db.exec(await readFile(new URL('./supplemental-schema.sql',import.meta.url),'utf8'));
 for(const row of plan.records)await h.db.query('INSERT INTO finance_review_supplement_v1.snapshots(snapshot_id,store_id,date_from,date_to,kind,financial_version,sales_revision,cost_revision,body,body_hash,observed_at,invalidated) SELECT snapshot_id,store_id,date_from,date_to,kind,financial_version,sales_revision,cost_revision,body,body_hash,observed_at,invalidated FROM jsonb_populate_record(NULL::finance_review_supplement_v1.snapshots,$1::jsonb)',[JSON.stringify(row)]);
 let calls=[],transactions=0;
 const db={transaction:fn=>{transactions++;return h.db.transaction(tx=>fn({exec:async sql=>{calls.push(sql);return tx.exec(sql);},query:async(sql,args)=>{calls.push(sql);return tx.query(sql,args);}}));}};
 const reader=createSupplementalService(db,auth,{now,validators:{acquisition:validateAcquisitionPayload}});
 const wrappers=[];
 for(const r of reports.filter(r=>r.scope.from>='2026-07-01')){
  calls=[];
  const wrapper=await reader.read(r.scope,'Bearer fictional',{edition:HISTORY_EDITION,versionId:r.versionId},'acquisition');
  assert.equal(wrapper.state,'supported',r.scope.from+' actual acquisition read must be supported');
  assert.deepEqual(wrapper.payload,plan.records.find(row=>row.date_from===r.scope.from).body.payload);
  assert.match(calls[0],/REPEATABLE READ, READ ONLY/);assert.match(calls[2],/store_memberships/);
  assert.equal(calls.length,{'2026-07-01':17,'2026-08-01':17,'2026-09-01':82,'2026-10-01':95}[r.scope.from],'Existing separate-reader SQL count regression');
  wrappers.push(wrapper);
 }
 const entries=reports.filter(r=>r.scope.from>='2026-07-01').map(r=>({month:composeHistoryMonth(r,{storeId:h.storeId,currency:'GBP',timezone:'Europe/London',edition:HISTORY_EDITION,anchor:'2024-11-01',period:{from:r.scope.from,to:r.scope.to},versionId:r.versionId}),acquisition:wrappers.find(w=>w.scope.from===r.scope.from).payload}));
 for(const from of ['2026-07-01','2026-08-01']){
  const selected=entries.filter(e=>e.month.selection.period.from>=from).slice(0,3);
  const baseline=reviewedPlanBaseline(selected);assert.ok(baseline,'Actual three-month Plan baseline must be supported');
  assert.equal(baseline.sourcePeriod.from,from);
  const projection=projectFuture(baseline.baseline30,futureDefaults(baseline.baseline30),'2026-11-29');assert.ok(projection);
  assert.ok(Math.abs(projection.ebitda-(from==='2026-07-01'?18915.0508064516:25575.2435483871))<1e-8,'Actual full-source Plan profit is unchanged');
  periods.push({from,baseline,projection});
 }
 {
  assert.equal(typeof reader.readPlan,'function');

  for(const from of ['2026-07-01','2026-08-01']){
   const targets=reports.filter(r=>r.scope.from>=from).slice(0,3),months=targets.map(r=>({from:r.scope.from,to:r.scope.to,versionId:r.versionId}));
   calls=[];const beforeTransactions=transactions;
   const batch=await reader.readPlan({storeId:h.storeId,currency:'GBP'},'Bearer fictional',months);
   assert.equal(transactions-beforeTransactions,1,'Plan batch must use one fresh transaction');
   assert.equal(batch.contract,'reviewed-plan-supplements-v1');assert.deepEqual(batch.scope,{storeId:h.storeId,currency:'GBP'});assert.equal(batch.edition,HISTORY_EDITION);
   assert.deepEqual(batch.months.map(m=>m.selection),months);
   assert.deepEqual(batch.months.map(m=>m.result),targets.map(r=>wrappers.find(w=>w.scope.from===r.scope.from)),'Batch must preserve exact individual acquisition envelopes');
   const composed=reviewedPlanBaseline(targets.map((r,i)=>({month:entries.find(e=>e.month.selection.period.from===r.scope.from).month,acquisition:batch.months[i].result.payload})));
   assert.deepEqual(composed,periods.find(p=>p.from===from).baseline);
   assert.deepEqual(projectFuture(composed.baseline30,futureDefaults(composed.baseline30),'2026-11-29'),periods.find(p=>p.from===from).projection);
   assert.equal(calls.length,from==='2026-07-01'?74:85,'Real batch SQL count regression');
   assert.equal(calls.filter(sql=>sql.includes('FROM finance_history_v2.contracts')).length,1,'Common contract metadata is read only once inside the member snapshot');
  }
  const months=reports.filter(r=>r.scope.from>='2026-07-01').slice(0,3).map(r=>({from:r.scope.from,to:r.scope.to,versionId:r.versionId}));
  const stale=await reader.readPlan({storeId:h.storeId,currency:'GBP'},'Bearer fictional',months.map((m,i)=>i?m:{...m,versionId:'10000000-0000-4000-8000-000000000099'}));
  assert.deepEqual(stale.months.map(m=>m.result.state),['unavailable','supported','supported']);
 }
 const denied=createSupplementalService(db,{auth:{getUser:async()=>({data:{user:{id:'10000000-0000-4000-8000-000000000099',is_anonymous:false}}})}},{now,validators:{acquisition:validateAcquisitionPayload}});
 calls=[];await assert.rejects(denied.read(reports[5].scope,'Bearer fictional',{edition:HISTORY_EDITION,versionId:reports[5].versionId},'acquisition'),/membership required/);
 assert.equal(calls.some(sql=>sql.includes('finance_review_supplement_v1')||sql.includes('finance_history_v2.')),false);
 {
  calls=[];await assert.rejects(denied.readPlan({storeId:h.storeId,currency:'GBP'},'Bearer fictional',reports.filter(r=>r.scope.from>='2026-07-01').slice(0,3).map(r=>({from:r.scope.from,to:r.scope.to,versionId:r.versionId}))),/membership required/);
  assert.equal(calls.some(sql=>sql.includes('finance_review_supplement_v1')||sql.includes('finance_history_v2.')),false);
 }
 await invalidateHistoryMonth(h,{from:'2026-04-01',to:'2026-04-30',reason:'Independent fictional mature-cohort dependency withdrawal'});
 for(const r of reports.filter(r=>r.scope.from>='2026-09-01'))assert.equal((await reader.read(r.scope,'Bearer fictional',{edition:HISTORY_EDITION,versionId:r.versionId},'acquisition')).state,'unavailable');
 {
  assert.equal(typeof reader.readPlan,'function');
  const months=reports.filter(r=>r.scope.from>='2026-07-01').slice(0,3).map(r=>({from:r.scope.from,to:r.scope.to,versionId:r.versionId}));
  const withdrawn=await reader.readPlan({storeId:h.storeId,currency:'GBP'},'Bearer fictional',months);
  assert.deepEqual(withdrawn.months.map(m=>m.result.state),['supported','supported','unavailable']);
 }
}finally{await h.db.close();}
});
