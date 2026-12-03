import {useLayoutEffect,useRef,useState} from 'react';
import {useAuth} from './auth/AuthProvider';
import {supabase} from './supabase';
import {reviewedReportingRequest} from './reviewedReportingRequest';
import {privateCashPreview,privateCashReadSelection,type PrivateCashScope,type PrivateCashReadContext,type PrivateCashPreview} from './privateCashCommentary';
type State={key:string;status:'loading'|'unavailable'|'ready';preview:PrivateCashPreview|null};
/** Explicitly opted-in review only; no answer cache or automatic publication.
 * The caller's accepted evidence identity clears/rechecks same-date changes.
 * It is not sent as authority. The server independently reads current sources;
 * this draft must not replace a normal page's facts without source-coherence
 * acceptance. A disabled or unsupported caller performs no request. */
export function usePrivateCashCommentary(scope:PrivateCashScope|null,selected:string[],context:PrivateCashReadContext={}){
 const auth=useAuth(),selection=privateCashReadSelection(auth,scope,selected,context);
 const [attempt,setAttempt]=useState(0),[state,setState]=useState<State>({key:'',status:'unavailable',preview:null});
 const key=JSON.stringify([selection,attempt]),active=useRef(key);active.current=key;
 useLayoutEffect(()=>{
  const controller=new AbortController();let stopped=false;
  const update=(status:State['status'],preview:PrivateCashPreview|null=null)=>{if(!stopped&&!controller.signal.aborted&&active.current===key)setState({key,status,preview});};
  if(!selection){setState({key,status:'unavailable',preview:null});return()=>controller.abort();}
  update('loading');
  const timeout=setTimeout(()=>{update('unavailable');controller.abort();},20000);
  void(async()=>{try{
   const raw=await reviewedReportingRequest('/api/cash-insight-preview',{...selection.scope,possibleCauseIds:JSON.stringify(selection.ids)},controller.signal,selection.userId,()=>supabase.auth.getSession());
   const preview=privateCashPreview(raw,selection.scope,selection.ids);update(preview?'ready':'unavailable',preview);
  }catch{update('unavailable');}finally{clearTimeout(timeout);}})();
  return()=>{stopped=true;clearTimeout(timeout);controller.abort();};
 },[key]);
 const current=!!selection&&state.key===key;
 return {preview:current?state.preview:null,loading:!!selection&&(!current||state.status==='loading'),error:current&&state.status==='unavailable',retry:()=>{if(selection)setAttempt(n=>n+1);}};
}
