import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {readPreparedFinancialMonthInTransaction,PREPARED_MONTH_READ_SQL} from './prepared-financial-reader.mjs';
import {createHistoryService} from './history-reader.mjs';
import {createHistoryRehearsal,importHistory,invalidateHistoryMonth} from './history-rehearsal.mjs';
import {refreshPreparedReporting} from './prepared-reporting-refresh.mjs';
import {HISTORY_EDITION} from './history-context.mjs';
const now=()=>new Date('2026-11-29T12:00:00.000Z');
const store='d7500000-0000-4000-8000-000000000009',scope={storeId:store,currency:'GBP',from:'2026-01-01',to:'2026-01-31'},selection={edition:HISTORY_EDITION,versionId:'00000000-0000-4000-8000-000000000001'};
test('private prepared seam refuses malformed scope/version before querying and has no fallback',async()=>{
 let calls=0;const tx={query:async()=>{calls++;throw Error('Private detail must not escape');}};
 for(const [s,o]of [[{...scope,currency:'USD'},{selection}],[scope,{selection:{...selection,edition:'old'}}],[scope,{}],[{...scope,to:'2026-01-30'},{selection}]])assert.equal((await readPreparedFinancialMonthInTransaction(tx,s,{...o,now})).state,'unavailable');
 assert.equal(calls,0);
 assert.deepEqual(await readPreparedFinancialMonthInTransaction(tx,scope,{selection,now}),{state:'unavailable',reason:'Prepared history evidence is not ready for this selection',contract:'history-v2-proposal'});assert.equal(calls,1);
});
test('prepared storage miss or duplicate is bounded unavailable after one indexed read',async()=>{
 for(const rows of [[],[{},{}]]){
  let queries=0;const r=await readPreparedFinancialMonthInTransaction({query:async(sql,args)=>{queries++;assert.equal(sql,PREPARED_MONTH_READ_SQL);assert.equal(args[0],store);return {rows};}},scope,{selection,now});assert.equal(r.state,'unavailable');assert.equal(queries,1);
 }
});
test('actual prepared month preserves financial and canonical CFO wire with member/current-source checks',{timeout:180000},async()=>{
 const h=await createHistoryRehearsal({withLoadedJanuary:false,now});
 try{
  await importHistory(h,{from:'2026-01-01',asOf:'2026-02-02'});
  await h.db.exec(await readFile(new URL('./supplemental-schema.sql',import.meta.url),'utf8'));
  await h.db.exec(await readFile(new URL('./prepared-reporting-schema.sql',import.meta.url),'utf8'));
  const auth={auth:{getUser:async()=>({data:{user:{id:h.reviewerId,is_anonymous:false}}})}};
  const canonical=createHistoryService(h.db,auth,{now}),fast=createHistoryService(h.db,auth,{now,preparedReporting:true});
  const chosen=(await canonical.available({storeId:h.storeId,currency:'GBP'},'Bearer fictional')).months[0],s={storeId:h.storeId,currency:'GBP',from:chosen.from,to:chosen.to},v={edition:HISTORY_EDITION,versionId:chosen.versionId};
  const before=await canonical.read(s,'Bearer fictional',v);assert.equal(before.state,'supported');assert.equal(before.cfoBriefing.status,'supported');
  assert.equal((await fast.read(s,'Bearer fictional',v)).state,'unavailable','Missing prepared set never secretly rebuilds history');
  await refreshPreparedReporting(h.db,{storeId:h.storeId,currency:'GBP'},{now});
  let calls=[];const observed={transaction:fn=>h.db.transaction(tx=>fn({exec:sql=>tx.exec(sql),query:async(sql,args)=>{calls.push(sql);return tx.query(sql,args);}}))};
  const monitored=createHistoryService(observed,auth,{now,preparedReporting:true});
  const after=await monitored.read(s,'Bearer fictional',v);assert.deepEqual(after,before,'The entire existing monthly financial/CFO response is preserved');
  assert.equal(calls.length,3,'set_config, membership and one prepared read');assert.equal(calls.at(-1),PREPARED_MONTH_READ_SQL);
  assert.equal(calls.some(sql=>/FROM finance_history_v2\.(orders|events|lines|refunds|returns)\b/.test(sql)),false,'No raw canonical history reconstruction');
  const expectedAnalysis=await canonical.analyze(s,'Bearer fictional',v);calls=[];const actualAnalysis=await monitored.analyze(s,'Bearer fictional',v);assert.deepEqual(actualAnalysis,expectedAnalysis,'Existing deterministic analysis is unchanged');assert.equal(calls.some(sql=>/FROM finance_history_v2\.(orders|events|lines|refunds|returns)\b/.test(sql)),false,'Prepared analysis never reconstructs history');
  calls=[];const denied=createHistoryService(observed,{auth:{getUser:async()=>({data:{user:{id:'00000000-0000-4000-8000-000000000099',is_anonymous:false}}})}},{now,preparedReporting:true});await assert.rejects(denied.read(s,'Bearer fictional',v),/membership required/);assert.equal(calls.some(sql=>sql.includes('prepared_months')),false);
  assert.equal((await fast.read(s,'Bearer fictional',{...v,versionId:'00000000-0000-4000-8000-000000000099'})).state,'unavailable');
  await h.db.query("UPDATE public.stores SET timezone='UTC' WHERE id=$1",[h.storeId]);assert.equal((await fast.read(s,'Bearer fictional',v)).state,'unavailable','Live store timezone cannot drift silently');await h.db.query("UPDATE public.stores SET timezone='Europe/London' WHERE id=$1",[h.storeId]);
  await invalidateHistoryMonth(h,{from:s.from,to:s.to,reason:'Fictional current prepared source withdrawal'});assert.equal((await fast.read(s,'Bearer fictional',v)).state,'unavailable');
  assert.equal((await canonical.read(s,'Bearer fictional',v)).state,'unavailable','Canonical rollback path also observes withdrawal');
 }finally{await h.db.close();}
});
