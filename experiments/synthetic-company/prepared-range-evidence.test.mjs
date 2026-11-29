import test from 'node:test';
import assert from 'node:assert/strict';
import {createHistoryRehearsal,importHistory} from './history-rehearsal.mjs';
import {readHistoryInTransaction,createHistoryService} from './history-reader.mjs';
import {validatedHistoryDaily,readHistoryRangeInTransaction} from './history-range-reader.mjs';
import {prepareHistoryRangeEvidence,validatePreparedRangeEvidence,readPreparedHistoryRangePart} from './prepared-range-evidence.mjs';
import {HISTORY_EDITION} from './history-context.mjs';
const now=()=>new Date('2026-11-29T12:00:00.000Z');
test('compact dated witness exactly preserves custom range allocation, actual cash and full response',async()=>{
 const h=await createHistoryRehearsal({now});
 try{
  await importHistory(h,{from:'2025-01-01',asOf:'2025-02-01'});
  const scope={storeId:h.storeId,currency:'GBP',from:'2025-01-01',to:'2025-01-31'};
  const versionId=(await h.db.query('SELECT snapshot_id FROM finance_history_v2.seals WHERE store_id=$1 AND date_from=$2',[h.storeId,scope.from])).rows[0].snapshot_id;
  let witness;
  const monthly=await readHistoryInTransaction(h.db,scope,{now,selection:{edition:HISTORY_EDITION,versionId},captureValidatedSources:w=>{witness=w.report;}});
  assert.equal(monthly.state,'supported');
  const daily=validatedHistoryDaily(witness,scope,versionId),rangeEvidence=prepareHistoryRangeEvidence(witness,scope,versionId,daily);
  const record={scope,monthly,financialVersionId:versionId,salesRevision:monthly.salesRevision,costRevision:monthly.costRevision,daily,rangeEvidence};
  assert.equal(validatePreparedRangeEvidence(rangeEvidence,scope,versionId),true);
  const auth={auth:{getUser:async()=>({data:{user:{id:h.reviewerId,is_anonymous:false}}})}};
  const service=createHistoryService(h.db,auth,{now});
  for(const [from,to]of [['2025-01-01','2025-01-07'],['2025-01-09','2025-01-29'],['2025-01-31','2025-01-31'],['2025-01-01','2025-01-31']]){
   const part={...scope,from,to},selection={edition:HISTORY_EDITION,versions:[{from:scope.from,to:scope.to,versionId}]};
   const expected=await service.range(part,'Bearer fictional',selection);
   const actual=await readHistoryRangeInTransaction(h.db,part,{now,selection,readMonth:async()=>monthly,readDaily:()=>daily,readPreparedPart:(_f,_c,p)=>readPreparedHistoryRangePart(record,p)});
   assert.equal(expected.state,'supported');assert.deepEqual(actual,expected,from+' through '+to);
  }
  const bad=structuredClone(rangeEvidence);bad.daily[0].date='2025-01-02';assert.equal(validatePreparedRangeEvidence(bad,scope,versionId),false);
  assert.throws(()=>readPreparedHistoryRangePart(record,{...scope,from:'2024-12-31'}),/selection/);
  const unavailable=structuredClone(record);unavailable.rangeEvidence.daily[0].accounts.bank++;
  assert.equal(readPreparedHistoryRangePart(unavailable,{...scope,to:scope.from}).cashDatedPortion.state,'unavailable','mismatched dated cash is withheld rather than inferred from profit');
 }finally{await h.db.close();}
});
