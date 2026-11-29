import {reviewedReportingRequest} from '../reviewedReportingRequest.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import vm from 'node:vm';
const require=createRequire(import.meta.url),ts=require('typescript');
const compiled=ts.transpileModule(readFileSync(new URL('./useReviewedPlanBaseline.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
// Isolated hook orchestration: validation/formula contracts have their own real-fixture tests.
function harness(fetcher){
 const months=[1,2,3].map(n=>({selection:{storeId:'store',currency:'GBP',edition:'reviewed',versionId:'v'+n,period:{from:`2026-0${n}-01`,to:`2026-0${n}-28`}},evidence:{},input:{profit:{state:'complete'}}}));
 const history={userId:'user',storeId:'store',month:months[2],selection:months[2].selection,loading:false,loadingMonths:false,error:null,retry(){}};
 const state={isSuccess:false,isFetching:true,isError:false,data:null},calls={builder:0,actualRetry:0},baseline={accepted:true};let options;
 const dependencies={
 '@tanstack/react-query':{useQuery(o){options=o;return {...state,refetch(){}};}},
 '../auth/AuthProvider':{useActiveStore:()=>history.storeId,useAuth:()=>({userId:history.userId})},
 '../useReportingSelection':{useReportingSelection:()=>({selection:{}})},
 '../reportingRange':{requestedReportingRange:()=>null},
 './plan-range-anchor':{planBaselineMonthForRange:()=>undefined},
 '../useReviewedHistory':{useReviewedHistory:()=>history},
 '../useReviewedHistorySeries':{useReviewedHistorySeries:(_h,count)=>count===3?{months,status:'supported',failureKind:null,retry(){}}:{months:[],status:'unavailable',error:'Independent actuals failed',retry(){calls.actualRetry++;}}},
 '../reviewedSupplement':{reviewedSupplement:raw=>raw?.state==='unavailable'?null:raw},
 '../supabase':{supabase:{auth:{getSession:async()=>({data:{session:{user:{id:'user'},access_token:'token'}}})}}},
 './reviewed-plan-baseline':{reviewedPlanBaseline(entries){calls.builder++;assert.equal(entries.length,3);return baseline;}},
 '../marketing/acquisition-evidence':{acquisitionFinancialContext:()=>({}),acquisitionView:()=>({economicsView:{},economics:{first:{acquisitionMetricsState:'supported'}},coverage:{paidFirstCustomers:1}})},
 '../marketing/linked-model':{linkedMarketingMetrics:()=>({revenue:10,beforeAds:8,advertising:2,overheads:1})},
 './plan-baseline-evidence':{classifyPlanBaseline:input=>({kind:input.acquisitionLoading?'loading':input.result?.baseline?'supported':input.result?.months.some(m=>m.state==='read-failed')?'acquisition-read-failure':'unavailable'})}
 };
 let failedIndex=-1,fetches=0;
 const sandbox={exports:{},require:name=>{assert.ok(dependencies[name],name);return dependencies[name];},URLSearchParams,fetch:async(url,options)=>{calls.http=(calls.http??0)+1;return fetcher?fetcher(url,options):{ok:failedIndex!==-2,json:async()=>batch(url,failedIndex)};}};
 dependencies['../reviewedReportingRequest']={reviewedReportingRequest:(...args)=>reviewedReportingRequest(...args,sandbox.fetch)};
 vm.runInNewContext(compiled,sandbox);const render=()=>sandbox.exports.useReviewedPlanBaseline();
 return {render,state,calls,baseline,history,async read(failure=-1,signal=new AbortController().signal){render();failedIndex=failure;fetches=0;state.data=await options.queryFn({signal});state.isSuccess=true;state.isFetching=false;return render();}};
}
test('one unsupported acquisition month retains accepted other months and never calls baseline builder',async()=>{
 const h=harness(),result=await h.read(1);assert.equal(result.baseline,null);assert.equal(result.status.kind,'unavailable');assert.deepEqual(Array.from(result.acquisitionMonths,m=>m.state),['supported','unsupported','supported']);assert.equal(h.calls.builder,0);assert.equal(result.acquisitionMonths[0].supplement.snapshotId,'snapshot');
});
test('refetch and changed user with cached query data withhold prior baseline and acquisition rows',async()=>{
 const h=harness();assert.equal((await h.read()).baseline,h.baseline);h.state.isFetching=true;let result=h.render();assert.equal(result.baseline,null);assert.equal(result.acquisitionMonths.length,0);h.state.isFetching=false;h.history.userId=null;result=h.render();assert.equal(result.baseline,null);assert.equal(result.acquisitionMonths.length,0);
});
test('independent failed actuals history does not gate accepted three-month baseline and remains retryable',async()=>{
 const h=harness(),result=await h.read();assert.equal(result.baseline,h.baseline);assert.equal(result.actualsStatus,'unavailable');assert.equal(result.actualsError,'Independent actuals failed');result.retryActuals();assert.equal(h.calls.actualRetry,1);assert.equal(h.calls.builder,1);
});


function batch(url,unsupported=-1){
 const q=new URL(url,'https://fixture.invalid').searchParams;
 assert.equal(new URL(url,'https://fixture.invalid').pathname,'/api/supplemental-reporting/plan-baseline');
 return {contract:'reviewed-plan-supplements-v1',scope:{storeId:q.get('storeId'),currency:q.get('currency')},edition:q.get('edition'),months:JSON.parse(q.get('months')).map((selection,index)=>({selection,result:index===unsupported?{state:'unavailable'}:{payload:{accepted:true},snapshotId:'snapshot',observedAt:'date',financialVersionId:'version',salesRevision:'sales',costRevision:'cost'}}))};
}
const response=body=>({ok:true,json:async()=>body});
const tick=()=>new Promise(resolve=>setImmediate(resolve));
test('Plan requests its three exact financial months once and keeps response order',async()=>{
 let requested;
 const h=harness(async url=>{requested=batch(url);return response(requested);});
 const result=await h.read();assert.equal(h.calls.http,1);assert.equal(result.baseline,h.baseline);assert.equal(h.calls.builder,1);
 assert.deepEqual(requested.months.map(row=>row.selection),[1,2,3].map(n=>({from:`2026-0${n}-01`,to:`2026-0${n}-28`,versionId:'v'+n})));
 assert.deepEqual(Array.from(result.acquisitionMonths,m=>m.month.selection.period.from),['2026-01-01','2026-02-01','2026-03-01']);
});
test('wrong batch business, currency, edition, ordering or version never becomes any Plan input',async()=>{
 const changes=[b=>b.scope.storeId='other',b=>b.scope.currency='USD',b=>b.edition='other',b=>b.contract='other',b=>b.months.reverse(),b=>b.months[0].selection.versionId='other',b=>b.months[0].selection.from='2025-12-01',b=>b.months.pop(),b=>b.months.push(b.months[0]),b=>b.scope.extra='unreviewed'];
 for(const change of changes){
  const h=harness(async url=>{const b=batch(url);change(b);return response(b);});const result=await h.read();
  assert.equal(result.baseline,null);assert.equal(h.calls.builder,0);assert.equal(h.calls.http,1);assert.deepEqual(Array.from(result.acquisitionMonths,m=>m.state),['read-failed','read-failed','read-failed']);
 }
});
test('failed batch read keeps financial baseline evidence but exposes no acquisition baseline or automatic retry',async()=>{
 const h=harness();const result=await h.read(-2);
 assert.equal(result.baseline,null);assert.equal(h.calls.builder,0);assert.equal(h.calls.http,1);assert.deepEqual(Array.from(result.acquisitionMonths,m=>m.state),['read-failed','read-failed','read-failed']);assert.ok(result.acquisitionMonths.every(m=>m.month.input.profit.state==='complete'));
});
test('cancelling a Plan selection aborts its single batch read and never builds a baseline',async()=>{
 const controller=new AbortController();let started=0,aborted=0;
 const h=harness(async (_url,{signal})=>{started++;return new Promise((_,reject)=>signal.addEventListener('abort',()=>{aborted++;reject(signal.reason);},{once:true}));});
 const reading=h.read(-1,controller.signal);await tick();assert.equal(started,1);controller.abort();await assert.rejects(reading);await tick();assert.equal(aborted,1);assert.equal(h.calls.builder,0);assert.equal(h.render().baseline,null);
});
