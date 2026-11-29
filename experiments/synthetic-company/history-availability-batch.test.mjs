import test from 'node:test';
import assert from 'node:assert/strict';
import {createHistoryRehearsal,importHistory,invalidateHistoryMonth} from './history-rehearsal.mjs';
import {createHistoryService} from './history-reader.mjs';
const now=()=>new Date('2026-11-29T10:00:00Z');
const auth=id=>({auth:{getUser:async()=>({data:{user:{id,is_anonymous:false}}})}});
function measured(db,change=(_sql,result)=>result){
 const calls=[];
 return {calls,transaction:fn=>db.transaction(tx=>fn({exec:async sql=>{calls.push(sql);return tx.exec(sql);},query:async(sql,args)=>{calls.push(sql);return change(sql,await tx.query(sql,args));}}))};
}
test('24-month availability batches transport, preserves exact candidate catalogue and checks fresh membership/invalidation',{timeout:300000},async()=>{
 const h=await createHistoryRehearsal({withLoadedJanuary:false,now});
 try{
  await importHistory(h,{from:'2024-11-01',asOf:'2026-11-05'});
  const db=measured(h.db),service=createHistoryService(db,auth(h.reviewerId),{now});
  const scope={storeId:h.storeId,currency:'GBP'};
  const listing=await service.available(scope,'Bearer fictional');
  assert.equal(listing.months.length,24);assert.equal(db.calls.length,11);
  assert.match(db.calls[0],/REPEATABLE READ, READ ONLY/);assert.match(db.calls[1],/set_config/);assert.match(db.calls[2],/public.store_memberships/);
  assert.ok(db.calls.every(sql=>!sql.includes('finance_history_v2.orders')&&!sql.includes('finance_history_v2.events')),'Availability does not certify or reconstruct financial sources');
  const rows=(await h.db.query('SELECT snapshot_id,date_from::text,date_to::text FROM finance_history_v2.seals ORDER BY date_from')).rows;
  assert.deepEqual(listing.months,rows.map(row=>({from:row.date_from,to:row.date_to,snapshotId:row.snapshot_id,versionId:row.snapshot_id,requiresExplicitSelection:true,versions:[{versionId:row.snapshot_id,status:'selected',kind:'base'}]})));
  assert.equal(listing.requiresReadValidation,true);
  await invalidateHistoryMonth(h,{from:'2026-09-01',to:'2026-09-30',reason:'Fictional source withdrawal after first read'});
  const next=await service.available(scope,'Bearer fictional');assert.equal(next.months.length,23);assert.equal(next.months.some(m=>m.from==='2026-09-01'),false);
  db.calls.length=0;const denied=createHistoryService(db,auth('10000000-0000-4000-8000-000000000099'),{now});
  await assert.rejects(denied.available(scope,'Bearer fictional'),/membership required/);
  assert.equal(db.calls.some(sql=>sql.includes('finance_history_v2.')),false,'No source metadata is read before membership succeeds');
 }finally{await h.db.close();}
});
test('batch transport retains duplicate/missing/corrupt authority refusal instead of choosing an arbitrary month row',{timeout:300000},async()=>{
 const h=await createHistoryRehearsal({withLoadedJanuary:false,now});
 try{
  await importHistory(h,{from:'2025-01-01',asOf:'2025-03-01'});
  const scope={storeId:h.storeId,currency:'GBP'};
  const read=change=>createHistoryService(measured(h.db,change),auth(h.reviewerId),{now}).available(scope,'Bearer fictional');
  const coverage=sql=>sql.includes('FROM finance_history_v2.coverage')&&sql.includes("kind='month'");
  const duplicate=await read((sql,result)=>coverage(sql)?{...result,rows:[...result.rows,result.rows[0]]}:result);
  assert.equal(duplicate.months.length,1);assert.equal(duplicate.months[0].from,'2025-02-01');
  const missing=await read((sql,result)=>coverage(sql)?{...result,rows:result.rows.filter(row=>row.scope_from!=='2025-01-01')}:result);
  assert.deepEqual(missing,duplicate);
  const corrupt=await read((sql,result)=>coverage(sql)?{...result,rows:result.rows.map((row,index)=>index?row:{...row,source_hash:'0'.repeat(64)})}:result);
  assert.deepEqual(corrupt,duplicate);
  const duplicateSeal=await read((sql,result)=>sql.startsWith('SELECT s.*,s.date_from::text')?{...result,rows:[...result.rows,result.rows[0]]}:result);
  assert.deepEqual(duplicateSeal,duplicate);
 }finally{await h.db.close();}
});
