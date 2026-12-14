import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
const ts=createRequire(import.meta.url)('typescript');
const source=fs.readFileSync(new URL('./useProfitMatchedYear.ts',import.meta.url),'utf8');
const compiled=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText.replace(/^import .*;\n/gm,'').replace('export function','function');
function run(overrides={},queryState={isSuccess:true,isFetching:false,data:{checked:true}}){
 let query,requested;
 const history={userId:'member',storeId:'A',month:{},loading:false,loadingMonths:false,error:null,months:[{versionId:'prior-current'}],selection:{storeId:'A',currency:'GBP',timezone:'Europe/London',edition:'edition',anchor:'2024-11-01',period:{from:'2026-11-01',to:'2026-11-30'},versionId:'current'},reporting:{selection:{comparison:'rolling'}},...overrides};
 const compose=(raw,expected)=>({raw,selection:expected});
 const fn=new Function('useQuery','reportingComparisonRange','reportingRangeSources','composeReviewedRange','reviewedReportingRequest','supabase',compiled+';return useProfitMatchedYear;');
 const result=fn(options=>{query=options;return queryState},selection=>{requested=selection;return {from:'2025-11-01',to:'2025-11-30'}},()=>history.months,compose,()=>{},{})(history);
 return {result,query,requested};
}
test('Sankey last year resolves independently of rolling/none/custom headline and binds own versions',()=>{
 for(const comparison of ['rolling','none','month','last-year']){
  const {result,query,requested}=run({reporting:{selection:{comparison}}});
  assert.equal(requested.comparison,'last-year');assert.equal(query.enabled,true);
  assert.deepEqual(result.month.selection.period,{from:'2025-11-01',to:'2025-11-30'});
  assert.deepEqual(result.month.selection.versions,[{versionId:'prior-current'}]);
  assert.equal(result.month.selection.storeId,'A');assert.equal(result.month.selection.currency,'GBP');
 }
});
test('stale/loading/error/auth loss and missing source never display cached prior-year result',()=>{
 for(const override of [{month:null},{loading:true},{loadingMonths:true},{error:'denied'},{userId:null}])assert.equal(run(override).result.month,null);
 assert.equal(run({}, {isSuccess:true,isFetching:true,data:{old:true}}).result.month,null);
 assert.equal(run({}, {isSuccess:false,isFetching:false,data:{old:true}}).result.month,null);
});
test('company and source-version replacement change cache identity without prior cached placeholder',()=>{
 const a=run(),b=run({selection:{...a.result.month.selection,storeId:'B'},months:[{versionId:'replacement'}]});
 assert.notDeepEqual(a.query.queryKey,b.query.queryKey);assert.equal(b.query.placeholderData,undefined);assert.equal(b.query.retry,false);
});
