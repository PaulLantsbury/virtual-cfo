import {useQuery} from '@tanstack/react-query';
import {supabase} from './supabase';
import {reviewedReportingRequest} from './reviewedReportingRequest';
import type {useReviewedHistory} from './useReviewedHistory';
import {observedRange} from './observedSupplementEvidence';
export type {ObservedRange} from './observedSupplementEvidence';
/** Separate observed activity may be supported when the open month's costs are not. */
export function useObservedSupplement(history:ReturnType<typeof useReviewedHistory>){
 const {from,to}=history.selection.period;
 const enabled=import.meta.env.VITE_OBSERVED_SUPPLEMENT_DISPLAY==='true'&&!!history.userId&&!!history.storeId&&from>='2026-11-01'&&to<='2026-12-19'&&from<=to;
 const query=useQuery({queryKey:['observed-supplement',history.userId,history.storeId,from,to],enabled,retry:false,placeholderData:undefined,queryFn:({signal})=>reviewedReportingRequest('/api/supplemental-reporting/observed',{storeId:history.storeId,currency:'GBP',from,to},signal,history.userId,()=>supabase.auth.getSession())});
 return {current:enabled&&!query.isFetching&&!query.isError?observedRange(query.data,history.storeId,from,to):null,loading:enabled&&query.isFetching,error:enabled&&query.isError?'Observed activity could not be checked.':null,retry:()=>{if(enabled)void query.refetch();}};
}
