import {useQuery} from '@tanstack/react-query';
import {useAuth} from './auth/AuthProvider';
import {supabase} from './supabase';
import {reviewedReportingRequest} from './reviewedReportingRequest';
import {privateCashPreview,type PrivateCashScope} from './privateCashCommentary';
export function usePrivateCashCommentary(scope:PrivateCashScope|null,selected:string[]){
 const {userId}=useAuth();
 const enabled=import.meta.env.DEV&&import.meta.env.VITE_CASH_INSIGHT_PREVIEW==='true'&&!!userId&&!!scope;
 const ids=[...selected].sort();
 const query=useQuery({queryKey:['private-cash-commentary',userId,scope,ids],enabled,retry:false,placeholderData:undefined,queryFn:({signal})=>reviewedReportingRequest('/api/cash-insight-preview',{...scope!,possibleCauseIds:JSON.stringify(ids)},signal,userId,()=>supabase.auth.getSession())});
 const preview=enabled&&scope&&query.isSuccess&&!query.isFetching&&!query.isError?privateCashPreview(query.data,scope,ids):null;
 return {preview,loading:enabled&&query.isFetching,error:enabled&&!query.isFetching&&(query.isError||(query.isSuccess&&!preview)),retry:()=>{if(enabled)void query.refetch();}};
}
