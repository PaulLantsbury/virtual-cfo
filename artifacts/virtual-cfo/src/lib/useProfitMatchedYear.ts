import {useQuery} from '@tanstack/react-query';
import type {useReviewedHistory} from './useReviewedHistory';
import {reportingComparisonRange} from './reportingComparisonRange';
import {reportingRangeSources} from './reportingRangeSources';
import {composeReviewedRange,type ReviewedRangeSelection} from './reporting-range/composition';
import {reviewedReportingRequest} from './reviewedReportingRequest';
import {supabase} from './supabase';
/** Independent last-year evidence: headline comparison choices never redirect this read. */
export function useProfitMatchedYear(history:ReturnType<typeof useReviewedHistory>){
 const range=reportingComparisonRange({...history.reporting.selection,comparison:'last-year'});
 const versions=reportingRangeSources(history.months,range);
 const expected:ReviewedRangeSelection={...history.selection,period:{from:range?.from??'',to:range?.to??''},versions:versions??[]};
 const enabled=!!history.userId&&!!history.month&&!history.loading&&!history.loadingMonths&&!history.error&&!!range&&!!versions;
 const query=useQuery({queryKey:['profit-matched-year',history.userId,expected],enabled,retry:false,placeholderData:undefined,
  queryFn:({signal})=>reviewedReportingRequest('/api/history-reporting/range',{storeId:expected.storeId,currency:expected.currency,edition:expected.edition,from:expected.period.from,to:expected.period.to,versions:JSON.stringify(expected.versions)},signal,history.userId,()=>supabase.auth.getSession(),undefined,'background')});
 return {month:enabled&&query.isSuccess&&!query.isFetching?composeReviewedRange(query.data,expected):null,loading:enabled&&query.isFetching,range};
}
