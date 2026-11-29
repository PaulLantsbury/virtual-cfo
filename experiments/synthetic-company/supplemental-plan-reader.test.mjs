import test from 'node:test';
import assert from 'node:assert/strict';
import {createSupplementalService,supplementalDigest,validPlanSupplementMonths} from './supplemental-reader.mjs';
import {HISTORY_EDITION} from './history-context.mjs';
const scope={storeId:'d7500000-0000-4000-8000-000000000009',currency:'GBP'};
const now=()=>new Date('2026-11-20T18:00:00Z');
const months=Array.from({length:7},(_,i)=>({from:`2026-${String(i+4).padStart(2,'0')}-01`,to:new Date(Date.UTC(2026,i+4,0)).toISOString().slice(0,10),versionId:`21000000-0000-4000-8000-${String(i+4).padStart(12,'0')}`}));
const chosen=months.slice(4);
function fixture(){
 const calls=[],reads=[],authCalls=[],behavior=new Map();let member=true;
 const reports=new Map(months.map(m=>[m.from,{state:'supported',contract:'history-v2-proposal',versionId:m.versionId,scope:{...scope,from:m.from,to:m.to},metadata:{edition:HISTORY_EDITION,sourceBasis:'synthetic-local',verification:'canonical-source-revision-only'},salesRevision:'a'.repeat(64),costRevision:'b'.repeat(64),profit:{state:'complete'},components:{cogs:100,variableCosts:10,advertising:10,overheadIncludingDA:10,depreciationAmortisation:1}}]));
 const dependencies=months.slice(0,6).map(m=>({...m,salesRevision:'a'.repeat(64),costRevision:'b'.repeat(64)}));
 const rows=new Map(months.map((m,i)=>{
  const economics=i>=5?{mature:{},dependencies:structuredClone(dependencies)}:{mature:null,dependencies:[]};
  const body={contract:'reviewed-supplement-v1',kind:'acquisition',scope:{...scope,from:m.from,to:m.to,timezone:'Europe/London'},financialVersionId:m.versionId,salesRevision:'a'.repeat(64),costRevision:'b'.repeat(64),sourceBasis:'synthetic-local',observedAt:'2026-11-20T17:00:00Z',payload:{pence:100+i,economics}};
  return [m.from,{snapshot_id:`41000000-0000-4000-8000-${String(i+4).padStart(12,'0')}`,store_id:scope.storeId,scope_from:m.from,scope_to:m.to,kind:'acquisition',financial_version:m.versionId,sales_revision:body.salesRevision,cost_revision:body.costRevision,body,body_hash:supplementalDigest(body),observed_at:new Date(body.observedAt),invalidated:false}];
 }));
 const tx={exec:async sql=>calls.push(sql),query:async(sql,args)=>{calls.push(sql);if(sql.includes('set_config'))return {rows:[{}]};if(sql.includes('store_memberships'))return {rows:member?[{store_id:scope.storeId}]:[]};if(sql.includes('snapshots'))return {rows:rows.has(args[1])?[rows.get(args[1])]:[]};throw Error('private SQL unexpected');}};
 const db={transaction:async fn=>{calls.push('transaction');return fn(tx);}};
 const auth={auth:{getUser:async token=>{authCalls.push(token);return {data:{user:{id:'30000000-0000-4000-8000-000000000001',is_anonymous:false}}};}}};
 const readHistory=async(gotTx,s,opts)=>{assert.equal(gotTx,tx);assert.equal(+opts.now(),+now());reads.push({scope:structuredClone(s),selection:structuredClone(opts.selection)});const r=structuredClone(reports.get(s.from));const change=behavior.get(s.from);return change?change(r,opts):r;};
 const service=createSupplementalService(db,auth,{now,readHistory,validators:{acquisition:()=>true}});
 return {service,calls,reads,authCalls,behavior,rows,reports,setMember:v=>{member=v;}};
}
test('bounded Plan batch is exactly equal to three independent full monthly proofs with seven canonical reads instead of fourteen',async()=>{
 const h=fixture(),expected=[];
 for(const m of chosen)expected.push(await h.service.read({...scope,from:m.from,to:m.to},'Bearer old',{edition:HISTORY_EDITION,versionId:m.versionId},'acquisition'));
 assert.equal(h.reads.length,14);h.reads.length=0;h.calls.length=0;h.authCalls.length=0;
 const result=await h.service.readPlan(scope,'Bearer batch',chosen);
 assert.deepEqual(result,{contract:'reviewed-plan-supplements-v1',scope,edition:HISTORY_EDITION,months:chosen.map((selection,i)=>({selection,result:expected[i]}))});
 assert.equal(h.reads.length,7);assert.equal(h.calls.filter(c=>c==='transaction').length,1);assert.equal(h.calls.filter(c=>c.includes('store_memberships')).length,1);assert.deepEqual(h.authCalls,['batch']);
 assert.deepEqual(h.calls.slice(0,4),['transaction','SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY',"SELECT set_config('night_scout.profit_user_id',$1,true)",'SELECT store_id FROM public.store_memberships WHERE store_id=$1 AND user_id=$2']);
 result.months[0].result.payload.pence=0;assert.equal(h.rows.get(chosen[0].from).body.payload.pence,104);
});
test('scope, exact month/version bindings and three contiguous complete months reject before authentication',async()=>{
 const h=fixture();
 const badMonths=[[],chosen.slice(1),[...chosen,months[0]],[chosen[1],chosen[0],chosen[2]],[chosen[0],chosen[0],chosen[2]],chosen.map((m,i)=>i?m:{...m,from:'2026-08-02'}),chosen.map((m,i)=>i?m:{...m,to:'2026-08-30'}),chosen.map((m,i)=>i?m:{...m,versionId:'bad'}),chosen.map((m,i)=>i?m:{...m,userId:'extra'})];
 for(const value of badMonths){assert.equal(validPlanSupplementMonths(scope,value),false);await assert.rejects(h.service.readPlan(scope,'Bearer token',value),/three contiguous/);}
 for(const s of [{...scope,currency:'USD'},{...scope,storeId:'bad'},{...scope,userId:'extra'}])await assert.rejects(h.service.readPlan(s,'Bearer token',chosen));
 assert.equal(h.authCalls.length,0);assert.equal(h.calls.length,0);
});
test('membership denial happens before financial or supplemental reads and every new batch rechecks it',async()=>{
 const h=fixture();await h.service.readPlan(scope,'Bearer first',chosen);h.setMember(false);h.calls.length=0;h.reads.length=0;
 await assert.rejects(h.service.readPlan(scope,'Bearer second',chosen),/membership/);assert.equal(h.reads.length,0);assert.equal(h.calls.some(c=>c.includes('snapshots')),false);assert.deepEqual(h.authCalls,['first','second']);
});
test('earlier financial corrections, withdrawals and incomplete costs invalidate both mature months while preserving August diagnosis',async()=>{
 for(const change of [r=>({...r,salesRevision:'c'.repeat(64)}),r=>({...r,costRevision:'c'.repeat(64)}),r=>({...r,state:'unavailable'}),r=>({...r,profit:{state:'incomplete'}}),r=>({...r,components:{...r.components,cogs:null}})]){
  const h=fixture();h.behavior.set('2026-04-01',change);const result=await h.service.readPlan(scope,'Bearer batch',chosen);
  assert.deepEqual(result.months.map(m=>m.result.state),['supported','unavailable','unavailable']);assert.equal(h.reads.filter(r=>r.scope.from==='2026-04-01').length,1);
 }
});
test('next batch freshly observes dependency corrections, snapshot invalidation and changed versions without retained cache',async()=>{
 const h=fixture();await h.service.readPlan(scope,'Bearer first',chosen);h.reads.length=0;h.reports.get('2026-04-01').costRevision='c'.repeat(64);h.rows.get('2026-08-01').invalidated=true;
 const next=await h.service.readPlan(scope,'Bearer second',chosen);assert.deepEqual(next.months.map(m=>m.result.state),['unavailable','unavailable','unavailable']);assert.ok(h.reads.length>0);
 const changed=chosen.map((m,i)=>i?m:{...m,versionId:'22000000-0000-4000-8000-000000000008'});const v=await h.service.readPlan(scope,'Bearer third',changed);assert.equal(v.months[0].result.state,'unavailable');assert.equal(h.reads.some(r=>r.selection.versionId===changed[0].versionId),true);
});
test('failed dependency is not retried within batch and private diagnostics never escape',async()=>{
 const h=fixture();h.behavior.set('2026-04-01',()=>{throw Error('SECRET private account SQL');});const result=await h.service.readPlan(scope,'Bearer batch',chosen);
 assert.deepEqual(result.months.map(m=>m.result.state),['supported','unavailable','unavailable']);assert.equal(h.reads.filter(r=>r.scope.from==='2026-04-01').length,1);assert.doesNotMatch(JSON.stringify(result),/SECRET|private account|SQL/);
});
test('a different financial version in an earlier dependency never borrows the selected month proof',async()=>{
 const h=fixture(),row=h.rows.get('2026-10-01');
 row.body.payload.economics.dependencies[4].versionId='22000000-0000-4000-8000-000000000008';row.body_hash=supplementalDigest(row.body);
 const result=await h.service.readPlan(scope,'Bearer batch',chosen);
 assert.deepEqual(result.months.map(m=>m.result.state),['supported','supported','unavailable']);
 assert.equal(h.reads.filter(r=>r.scope.from==='2026-08-01').length,2);
 assert.equal(h.reads.filter(r=>r.scope.from==='2026-08-01'&&r.selection.versionId==='22000000-0000-4000-8000-000000000008').length,1);
});
test('only the affected monthly snapshot is withheld and new request observes its repair',async()=>{
 const h=fixture(),row=h.rows.get('2026-08-01');row.invalidated=true;
 const result=await h.service.readPlan(scope,'Bearer batch',chosen);assert.deepEqual(result.months.map(m=>m.result.state),['unavailable','supported','supported']);
 row.invalidated=false;assert.deepEqual((await h.service.readPlan(scope,'Bearer next',chosen)).months.map(m=>m.result.state),['supported','supported','supported']);
});
test('standalone reader still masks a failing trusted clock before any financial read',async()=>{
 const h=fixture(),service=createSupplementalService({transaction:async fn=>fn({exec:async()=>{},query:async()=>({rows:[{}]})})},{auth:{getUser:async()=>({data:{user:{id:'30000000-0000-4000-8000-000000000001',is_anonymous:false}}})}},{now:()=>{throw Error('private clock detail');},validators:{acquisition:()=>true},readHistory:async()=>{throw Error('must not read');}});
 const m=chosen[0],result=await service.read({...scope,from:m.from,to:m.to},'Bearer token',{edition:HISTORY_EDITION,versionId:m.versionId},'acquisition');assert.equal(result.state,'unavailable');assert.doesNotMatch(JSON.stringify(result),/private clock/);
});
