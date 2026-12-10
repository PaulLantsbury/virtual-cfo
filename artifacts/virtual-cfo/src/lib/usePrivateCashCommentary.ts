import {useLayoutEffect,useRef,useState} from 'react';
import {useAuth} from './auth/AuthProvider';
import {supabase} from './supabase';
import {reviewedReportingRequest} from './reviewedReportingRequest';
import {privateCashPreview,privateCashReadSelection,type PrivateCashScope,type PrivateCashReadContext,type PrivateCashPreview} from './privateCashCommentary';
type State={key:string;status:'loading'|'unavailable'|'ready';preview:PrivateCashPreview|null};
/** Explicitly opted-in review only; no answer cache or automatic publication.
 * Accepted current/prior financial and Cash snapshot identities key the read
 * and must match the server response. They are never sent as authority.
 * A disabled, loading, stale or unsupported caller performs no request. */
export function usePrivateCashCommentary(scope:PrivateCashScope|null,selected:string[],context:PrivateCashReadContext={}){
 const auth=useAuth(),selection=privateCashReadSelection(auth,scope,selected,context);
 const [attempt,setAttempt]=useState(0),[state,setState]=useState<State>({key:'',status:'unavailable',preview:null});
 const key=JSON.stringify([selection,attempt]),active=useRef(key);active.current=key;
 useLayoutEffect(()=>{
  const controller=new AbortController();let stopped=false,expiryTimer:ReturnType<typeof setTimeout>|undefined;
  const update=(status:State['status'],preview:PrivateCashPreview|null=null)=>{if(!stopped&&!controller.signal.aborted&&active.current===key)setState({key,status,preview});};
  if(!selection){setState({key,status:'unavailable',preview:null});return()=>controller.abort();}
  update('loading');
  const timeout=setTimeout(()=>{update('unavailable');controller.abort();},20000);
  void(async()=>{try{
   const raw=await reviewedReportingRequest('/api/cash-insight-preview',{...selection.scope,possibleCauseIds:JSON.stringify(selection.ids)},controller.signal,selection.userId,()=>supabase.auth.getSession());
   controller.signal.throwIfAborted();
   const preview=privateCashPreview(raw,selection.scope,selection.ids,selection.expectedSources);update(preview?'ready':'unavailable',preview);if(preview)expiryTimer=setTimeout(()=>update('unavailable'),Math.min(2147483647,Math.max(0,Date.parse(preview.expiresAt)-Date.now())));
  }catch{update('unavailable');}finally{clearTimeout(timeout);}})();
  return()=>{stopped=true;clearTimeout(timeout);clearTimeout(expiryTimer);controller.abort();};
 },[key]);
 const current=!!selection&&state.key===key;
 return {preview:current?state.preview:null,loading:!!selection&&(!current||state.status==='loading'),error:current&&state.status==='unavailable',retry:()=>{if(selection)setAttempt(n=>n+1);}};
}
