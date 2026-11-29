import {reviewedReportingRequest} from '../reviewedReportingRequest';
import {useQuery} from '@tanstack/react-query';
import {useReviewedHistory} from '../useReviewedHistory';
import {useReviewedHistorySeries} from '../useReviewedHistorySeries';
import {reviewedSupplement} from '../reviewedSupplement';
import {supabase} from '../supabase';
import {reviewedPlanBaseline} from './reviewed-plan-baseline';
import {acquisitionFinancialContext,acquisitionView} from '../marketing/acquisition-evidence';
import {linkedMarketingMetrics} from '../marketing/linked-model';
import {classifyPlanBaseline,type PlanBaselineMonthResult,type PlanBaselineReadResult} from './plan-baseline-evidence';
import {useActiveStore,useAuth} from '../auth/AuthProvider';
import {useReportingSelection} from '../useReportingSelection';
import {requestedReportingRange} from '../reportingRange';
import {planBaselineMonthForRange} from './plan-range-anchor';

const connectedDefaults={period:'last-month',view:'monthly',comparison:'none'} as const;

/** Three contiguous, explicitly selected reviewed months; no fixture or partial baseline. */
export function useReviewedPlanBaseline(){
 const storeId=useActiveStore(),{userId}=useAuth();
 const reporting=useReportingSelection(userId,storeId,connectedDefaults);
 const sourceMonthOverride=planBaselineMonthForRange(requestedReportingRange(reporting.selection));
 const history=useReviewedHistory({monthAnchorOnly:true,sourceMonthOverride}),series=useReviewedHistorySeries(history,3,'current');
 const actuals=useReviewedHistorySeries(history,12);
 const financialIncomplete=series.months.filter(month=>{const metrics=linkedMarketingMetrics(month);return month.input.profit?.state!=='complete'||!metrics||[metrics.revenue,metrics.beforeAds,metrics.advertising,metrics.overheads].some(v=>v===null);}).map(m=>m.selection.period.from+'–'+m.selection.period.to);
 const enabled=!!history.userId&&series.status==='supported'&&series.months.length===3&&!financialIncomplete.length;
 const query=useQuery({queryKey:['reviewed-plan-baseline',history.userId,history.storeId,series.months.map(m=>({selection:m.selection,evidence:m.evidence}))],enabled,retry:false,placeholderData:undefined,
 queryFn:async({signal})=>{
  const selected=series.months.map(month=>({from:month.selection.period.from,to:month.selection.period.to,versionId:month.selection.versionId}));
  const failed=(reason:string)=>({baseline:null,months:series.months.map(month=>({month,state:'read-failed' as const,reason,acquisition:null,supplement:null}))}) satisfies PlanBaselineReadResult;
  let batch:any;
  try{
   const s=series.months[0].selection;
   batch=await reviewedReportingRequest('/api/supplemental-reporting/plan-baseline',{storeId:s.storeId,currency:s.currency,edition:s.edition,months:JSON.stringify(selected)},signal,history.userId,()=>supabase.auth.getSession());
  }catch(error){if(signal.aborted)throw error;return failed('The matched acquisition read failed or sign-in could not be verified. Retry the source check.');}
  signal.throwIfAborted();
  // The single snapshot response must bind all three exact financial months
  // before any of its acquisition records can become a planning input.
  const exact=(value:any,keys:string)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).sort().join(',')===keys;
  if(!exact(batch,'contract,edition,months,scope')||batch.contract!=='reviewed-plan-supplements-v1'||!exact(batch.scope,'currency,storeId')||batch.scope.storeId!==history.storeId||batch.scope.currency!=='GBP'||batch.edition!==series.months[0].selection.edition||!Array.isArray(batch.months)||batch.months.length!==3||batch.months.some((row:any,i:number)=>!exact(row,'result,selection')||!exact(row.selection,'from,to,versionId')||row.selection.from!==selected[i].from||row.selection.to!==selected[i].to||row.selection.versionId!==selected[i].versionId))return failed('The matched acquisition batch did not match this exact financial baseline. Retry the source check.');
  const months:PlanBaselineMonthResult[]=series.months.map((month,index)=>{
   signal.throwIfAborted();
   try{
    const raw=batch.months[index].result,evidence=reviewedSupplement(raw,month,'acquisition');
    if(!evidence)return {month,state:'unsupported' as const,reason:raw&&typeof raw==='object'&&raw.state==='unavailable'?'No matched acquisition evidence is available for this month.':'The acquisition source did not match this exact financial version and revisions.',acquisition:null,supplement:null};
    const supplement={snapshotId:evidence.snapshotId,observedAt:evidence.observedAt,financialVersionId:evidence.financialVersionId,salesRevision:evidence.salesRevision,costRevision:evidence.costRevision};
    const view=acquisitionView(evidence.payload,acquisitionFinancialContext(month));
    if(!view||!view.economicsView||!view.economics?.first||view.economics.first.acquisitionMetricsState!=='supported'||view.coverage.paidFirstCustomers<=0)return {month,state:'unsupported' as const,reason:!view?'The customer/acquisition payload failed its matching-source validation.':'Matched first-order cost allocation and paid acquisition inputs are unavailable for this month.',acquisition:null,supplement};
    return {month,state:'supported' as const,reason:null,acquisition:evidence.payload,supplement};
   }catch(error){if(signal.aborted)throw error;return {month,state:'read-failed' as const,reason:'The matched acquisition read failed or sign-in could not be verified. Retry the source check.',acquisition:null,supplement:null};}
  });
  signal.throwIfAborted();
  const entries=months.flatMap(result=>result.state==='supported'?[{month:result.month,acquisition:result.acquisition}]:[]);
  const baseline=entries.length===3?reviewedPlanBaseline(entries):null;
  return {baseline,months} satisfies PlanBaselineReadResult;
 }});
 const result=enabled&&query.isSuccess&&!query.isFetching&&!query.isError?query.data:null;
 const status=classifyPlanBaseline({hasMonth:!!history.selection.period.from,hasVersion:!!history.selection.versionId,hasReviewedMonth:!!history.month,historyLoading:history.loading||history.loadingMonths,historyError:history.error,seriesStatus:series.status,seriesFailure:series.failureKind,financialMonths:series.months.length,financialIncomplete,acquisitionLoading:enabled&&query.isFetching,acquisitionError:enabled&&query.isError,result});
 const retryFinancial=()=>{history.retry();series.retry();};
 const retryAcquisition=()=>{if(enabled)void query.refetch();};
 return {history,actualMonths:actuals.months,actualsStatus:actuals.status,actualsError:actuals.error,retryActuals:actuals.retry,financialMonths:series.months,acquisitionMonths:result?.months??[],baseline:result?.baseline??null,status,
 loading:status.kind==='loading',retryFinancial,retryAcquisition,
 retry:()=>{retryFinancial();retryAcquisition();actuals.retry();}};
}
