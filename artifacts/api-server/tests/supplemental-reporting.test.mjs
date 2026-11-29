import test from 'node:test';import assert from 'node:assert/strict';import express from 'express';import http from 'node:http';
import {createSupplementalReportingRouter} from '../src/routes/supplemental-reporting.ts';
const edition='synthetic-history-v2-2026-11',storeId='d7500000-0000-4000-8000-000000000009',versionId='22222222-2222-4222-8222-222222222222';
const scope={storeId,currency:'GBP',from:'2025-01-01',to:'2025-01-31',edition,versionId,kind:'cash'};
async function run(service,callback){const app=express();app.use('/history',createSupplementalReportingRouter(service));const server=http.createServer(app);await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});try{await callback(async(query=scope,{path='',authorization='Bearer valid'}={})=>{const r=await fetch(`http://127.0.0.1:${server.address().port}/history${path}?${new URLSearchParams(query)}`,{headers:authorization?{authorization}:{}});return {status:r.status,body:await r.json(),cache:r.headers.get('cache-control')};});}finally{await new Promise(resolve=>server.close(resolve));}}

test('supplemental endpoint is disabled by default and never browser cached',()=>run(undefined,async request=>{const r=await request();assert.equal(r.status,503);assert.equal(r.cache,'no-store');}));
test('requires exact bearer, GBP, complete month/version/kind and no operator parameters',()=>{let calls=0;return run({read:async()=>{calls++;return {state:'unavailable'};}},async request=>{
 assert.equal((await request(scope,{authorization:''})).status,401);
 for(const q of [{...scope,currency:'USD'},{...scope,versionId:''},{...scope,kind:'bank-write'},{...scope,to:'2025-02-28'},{...scope,connection:'private'}])assert.equal((await request(q)).status,400);
 assert.equal(calls,0);
});});
test('returns only exact trusted result; rejects wrong business/version and hides internal errors',async()=>{
 await run({read:async(s,a,v,kind)=>({state:'supported',contract:'reviewed-supplement-v1',kind,financialVersionId:v.versionId,scope:{...s,timezone:'Europe/London'},payload:{}})},async request=>assert.equal((await request()).status,200));
 await run({read:async()=>({state:'supported',scope:{storeId:'other'}})},async request=>assert.equal((await request()).status,503));
 for(const [message,status] of [['Reviewer sign-in required',401],['Supplemental store membership required',403],['private SQL and connection secret',503]])await run({read:async()=>{throw Error(message);}},async request=>{const r=await request();assert.equal(r.status,status);assert.doesNotMatch(JSON.stringify(r.body),/SQL|secret|connection/);});
});

const planMonths=[['2025-01-01','2025-01-31'],['2025-02-01','2025-02-28'],['2025-03-01','2025-03-31']].map(([from,to],i)=>({from,to,versionId:`22222222-2222-4222-8222-22222222222${i}`}));
const planQuery={storeId,currency:'GBP',edition,months:JSON.stringify(planMonths)};
const planResult=()=>({contract:'reviewed-plan-supplements-v1',scope:{storeId,currency:'GBP'},edition,months:planMonths.map(selection=>({selection:{...selection},result:{state:'supported',snapshotId:selection.versionId,contract:'reviewed-supplement-v1',kind:'acquisition',scope:{storeId,currency:'GBP',timezone:'Europe/London',from:selection.from,to:selection.to},financialVersionId:selection.versionId,salesRevision:'a'.repeat(64),costRevision:'b'.repeat(64),sourceBasis:'synthetic-local',observedAt:'2026-11-29T10:00:00Z',payload:{fixture:'synthetic HTTP contract only'}}}))});
const noSingleRead=async()=>{throw Error('Batch must not fall back to ordinary source reads');};
test('Plan batch stays disabled without its trusted reader and is never browser cached',()=>run({read:noSingleRead},async request=>{
 const r=await request(planQuery,{path:'/plan-baseline'});assert.equal(r.status,503);assert.equal(r.cache,'no-store');
}));
test('Plan batch accepts only three ordered consecutive exact months, bounded input and a bearer',()=>{
 let calls=0;
 return run({read:noSingleRead,readPlan:async()=>{calls++;return planResult();}},async request=>{
  for(const authorization of ['', 'Basic valid','Bearer x,y'])assert.equal((await request(planQuery,{path:'/plan-baseline',authorization})).status,401);
  const wrongMonths=[[],planMonths.slice(0,2),[...planMonths,planMonths[2]],[...planMonths].reverse(),[planMonths[0],planMonths[0],planMonths[2]],planMonths.map((m,i)=>i===1?{...m,to:'2025-02-27'}:m),planMonths.map((m,i)=>i===1?{...m,versionId:'bad'}:m),planMonths.map((m,i)=>i===1?{...m,role:'admin'}:m)];
  const bad=[...wrongMonths.map(months=>({...planQuery,months:JSON.stringify(months)})),{...planQuery,months:'{'},{...planQuery,months:' '.repeat(4097)},{...planQuery,currency:'USD'},{...planQuery,edition:'other'},{...planQuery,storeId:'other'},{...planQuery,connection:'private'}];
  for(const q of bad)assert.equal((await request(q,{path:'/plan-baseline'})).status,400);
  assert.equal(calls,0);
 });
});
test('Plan batch forwards exact selections once and keeps per-month supported or unavailable outcomes',()=>{
 const result=planResult();result.months[1].result={state:'unavailable',contract:'reviewed-supplement-v1',reason:'private SQL details must not escape'};
 let calls=0;
 return run({read:noSingleRead,readPlan:async(s,a,months)=>{calls++;assert.deepEqual(s,{storeId,currency:'GBP'});assert.equal(a,'Bearer valid');assert.deepEqual(months,planMonths);return result;}},async request=>{
  const r=await request(planQuery,{path:'/plan-baseline'});assert.equal(r.status,200);assert.equal(calls,1);assert.equal(r.cache,'no-store');
  assert.deepEqual(r.body.months.map(m=>m.selection),planMonths);assert.equal(r.body.months[0].result.state,'supported');assert.equal(r.body.months[1].result.state,'unavailable');assert.equal(r.body.months[2].result.state,'supported');
  assert.doesNotMatch(JSON.stringify(r.body),/private|SQL/);assert.match(result.months[1].result.reason,/private SQL/,'HTTP projection must not mutate the service result');
 });
});
test('Plan batch refuses mismatched scope, ordering, versions and unexpected source fields',async()=>{
 const changes=[r=>r.scope.storeId='other',r=>r.scope.extra='private',r=>r.months.reverse(),r=>r.months.pop(),r=>r.months[0].selection.versionId=planMonths[1].versionId,r=>r.months[0].result.scope.storeId='other',r=>r.months[0].result.financialVersionId=planMonths[1].versionId,r=>r.months[0].result.kind='cash',r=>r.months[0].result.private='secret',r=>r.months[0].result={state:'unavailable',contract:'reviewed-supplement-v1',reason:'private',extra:'secret'}];
 for(const change of changes){const result=planResult();change(result);await run({read:noSingleRead,readPlan:async()=>result},async request=>{const r=await request(planQuery,{path:'/plan-baseline'});assert.equal(r.status,503);assert.doesNotMatch(JSON.stringify(r.body),/secret|private/);});}
});
test('Plan batch retains sign-in/member failures and masks internal service errors without fallback',async()=>{
 for(const [message,status]of [['Reviewer sign-in required',401],['Supplemental store membership required',403],['private SQL and connection secret',503]])await run({read:noSingleRead,readPlan:async()=>{throw Error(message);}},async request=>{const r=await request(planQuery,{path:'/plan-baseline'});assert.equal(r.status,status);assert.doesNotMatch(JSON.stringify(r.body),/SQL|secret|connection|private/);});
});
