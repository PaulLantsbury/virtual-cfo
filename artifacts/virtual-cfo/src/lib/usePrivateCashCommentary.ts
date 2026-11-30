import {useEffect,useState} from 'react';
import {hostedCashReviewEnabled,cashReviewTimeActive,CASH_REVIEW_END} from '../../../../experiments/synthetic-company/cash-insight-hosted-window.mjs';
import {useQuery} from '@tanstack/react-query';
import {useAuth} from './auth/AuthProvider';
import {supabase} from './supabase';
import {reviewedReportingRequest} from './reviewedReportingRequest';
import {privateCashPreview,type PrivateCashScope} from './privateCashCommentary';
export function usePrivateCashCommentary(scope:PrivateCashScope|null,selected:string[]){
 const {userId}=useAuth();
 const [timeOpen,setTimeOpen]=useState(()=>cashReviewTimeActive());
 useEffect(()=>{const wait=CASH_REVIEW_END-Date.now();if(wait<=0){setTimeOpen(false);return;}const timer=setTimeout(()=>setTimeOpen(false),wait);return()=>clearTimeout(timer);},[]);
 const windowOpen=timeOpen&&cashReviewTimeActive()&&((import.meta.env.DEV&&import.meta.env.VITE_CASH_INSIGHT_PREVIEW==='true')||hostedCashReviewEnabled(window.location.hostname));
 const enabled=windowOpen&&!!userId&&!!scope;
 const ids=[...selected].sort();
 const query=useQuery({queryKey:['private-cash-commentary',userId,scope,ids],enabled,retry:false,placeholderData:undefined,queryFn:({signal})=>reviewedReportingRequest('/api/cash-insight-preview',{...scope!,possibleCauseIds:JSON.stringify(ids)},signal,userId,()=>supabase.auth.getSession())});
 const preview=enabled&&scope&&query.isSuccess&&!query.isFetching&&!query.isError?privateCashPreview(query.data,scope,ids):null;
 return {windowOpen,preview,loading:enabled&&query.isFetching,error:enabled&&!query.isFetching&&(query.isError||(query.isSuccess&&!preview)),retry:()=>{if(enabled)void query.refetch();}};
}
