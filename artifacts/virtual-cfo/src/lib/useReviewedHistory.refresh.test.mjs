/** The real hook is exercised with controlled React/query ports. Source rows and
 * financial composition are the existing actual monthly acceptance fixture. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {reviewedBrowserMonth} from '../../tests/reviewed-pages.test-fixture.ts';
import * as supported from './v11/history-supported.ts';
import * as composition from './v11/history-composition.ts';
import {resolveHistoryMonthVersion} from './reportingMonth.ts';
const fixture=reviewedBrowserMonth('2025-01-01',0),s=fixture.month.selection,userId='60000000-0000-4000-8000-000000000001';
const listing={contract:'history-availability-v2',verification:'sealed-candidates-only',requiresReadValidation:true,storeId:s.storeId,currency:'GBP',timezone:'Europe/London',edition:s.edition,anchor:s.anchor,months:[{...s.period,snapshotId:s.versionId,versionId:s.versionId,versions:[{versionId:s.versionId,status:'selected',kind:'base'}]}]};
export function readHookOptions({refreshing=false,error=false,authority=listing,identity=userId,storeId=s.storeId,source}={}){
 let stateIndex=0;const options=[];
 const deps={
  './reportingMonth':{resolveHistoryMonthVersion},
  './useReportingSelection':{useReportingSelection:()=>({selection:{period:'last-month',view:'monthly',comparison:'none'},monthTouched:false,comparisonMonthTouched:false,setSelection:()=>{}})},
  './reportingRange':{reportingSourceMonth:()=>s.period.from,requestedReportingRange:()=>s.period},
  './reportingComparisonRange':{reportingComparisonRange:()=>null},
  './reportingRangeSources':{reportingRangeSources:()=>null},
  './reporting-range/composition':{composeReviewedRange:()=>null},
  react:{useEffect:()=>{},useRef:()=>({current:{phase:'cancelled'}}),useState:init=>{if(stateIndex++===0)return [{userId,storeId:s.storeId,...s.period,versionId:s.versionId,origin:'month'},()=>{}];return [typeof init==='function'?init():init,()=>{}];}},
  '@tanstack/react-query':{useQuery:option=>{options.push(option);return option.queryKey[0]==='new-reviewed-months'?{isSuccess:!error,isFetching:refreshing,isError:error,data:authority}:option.queryKey[0]==='new-reviewed-report'?{isSuccess:true,isFetching:false,isError:false,data:fixture.response}:{isSuccess:false,isFetching:false,isError:false};}},
  './auth/AuthProvider':{useActiveStore:()=>storeId,useAuth:()=>({userId:identity})},
  './supabase':{supabase:{auth:{getSession:async()=>({data:{session:{user:{id:identity},access_token:'fictional'}},error:null})}}},
  './reviewedReportingRequest':{reviewedReportingRequest:()=>{},reviewedRangeReadError:()=>null},
  './v11/history-supported':supported,
  './v11/history-composition':composition,
  './reviewHandoff':{createReviewHandoff:()=>({phase:'cancelled'}),reviewNavigationOwnership:{allows:()=>true}},
 };
 const body=source??readFileSync(new URL('./useReviewedHistory.ts',import.meta.url),'utf8');
 const code=ts.transpileModule(body,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const exports={};vm.runInNewContext(code,{exports,require:key=>{assert.ok(key in deps,key);return deps[key];},Date});
 return {result:exports.useReviewedHistory(),options};
}
test('availability refresh retains exact scheduling keys while withholding every displayed financial result',()=>{
 const accepted=readHookOptions(),pending=readHookOptions({refreshing:true});
 assert.ok(accepted.result.month,'Real financial fixture must compose before refresh');
 assert.equal(pending.result.month,null);assert.equal(pending.result.loadingMonths,true);
 assert.deepEqual(Array.from(pending.options[1].queryKey),Array.from(accepted.options[1].queryKey));
 assert.equal(pending.options[1].enabled,true,'Same exact report remains eligible while availability is checked');
 assert.equal(pending.result.selection.versionId,s.versionId);
});
test('availability failure, different user/store and changed selected version cannot expose previous financial results',()=>{
 for(const options of [{error:true},{identity:'another-user'},{storeId:'another-store'},{authority:{...listing,months:listing.months.map(m=>({...m,versionId:'90000000-0000-4000-8000-000000000099',versions:[{versionId:'90000000-0000-4000-8000-000000000099',status:'selected',kind:'base'}]}))}}]){
  const current=readHookOptions(options);assert.equal(current.result.month,null);assert.equal(current.options[1].enabled,false);
 }
});
