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

/** Manual-only POST. No queue/cache/retry/effect can dispatch a model request. */
export function usePrivateCashGeneration(scope:PrivateCashScope|null,context:PrivateCashReadContext={},onUnavailable:()=>void=()=>{}){
 const auth=useAuth(),selection=privateCashReadSelection(auth,scope,['supplierCredit'],context),key=JSON.stringify(selection),active=useRef(key);active.current=key;
 const [state,setState]=useState<{key:string;loading:boolean;attempted:boolean;preview:PrivateCashPreview|null}>({key:'',loading:false,attempted:false,preview:null});
 const controller=useRef<AbortController|null>(null),timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined),attempted=useRef(false);
 useLayoutEffect(()=>()=>{controller.current?.abort();clearTimeout(timer.current);},[key]);
 const generate=async()=>{
  if(!selection||attempted.current)return;attempted.current=true;
  const abort=new AbortController();controller.current=abort;
  const update=(loading:boolean,preview:PrivateCashPreview|null)=>{if(!abort.signal.aborted&&active.current===key)setState({key,loading,attempted:true,preview});};update(true,null);
  timer.current=setTimeout(()=>{update(false,null);abort.abort();onUnavailable();},20000);
  try{
   const session=await supabase.auth.getSession();abort.signal.throwIfAborted();
   if(session.error||session.data.session?.user.id!==selection.userId)throw Error();
   const query=new URLSearchParams({...selection.scope,possibleCauseIds:JSON.stringify(selection.ids)});
   const response=await fetch('/api/cash-insight-preview/generate?'+query,{method:'POST',headers:{Authorization:'Bearer '+session.data.session.access_token},signal:abort.signal});
   if(!response.ok)throw Error();const raw=await response.json();abort.signal.throwIfAborted();
   const preview=privateCashPreview(raw,selection.scope,selection.ids,selection.expectedSources,Date.now(),true);clearTimeout(timer.current);update(false,preview);if(!preview)onUnavailable();
   if(preview)timer.current=setTimeout(()=>update(false,null),Math.min(2147483647,Math.max(0,Date.parse(preview.expiresAt)-Date.now())));
  }catch{clearTimeout(timer.current);update(false,null);if(!abort.signal.aborted&&active.current===key)onUnavailable();}
 };
 return {generate,attempted:attempted.current,loading:state.key===key&&state.loading,preview:selection&&state.key===key?state.preview:null};
}
