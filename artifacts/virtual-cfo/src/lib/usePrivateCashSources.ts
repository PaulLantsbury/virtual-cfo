import {useLayoutEffect,useRef,useState} from 'react';
import {useAuth} from './auth/AuthProvider';
import {supabase} from './supabase';
import {reviewedReportingRequest} from './reviewedReportingRequest';
import {readPrivateCashSources} from './privateCashSources';
import type {AcceptedPrivateCashSources} from './privateCashCommentary';
export function usePrivateCashSources(enabled=false,month='2026-10'){
 const auth=useAuth(),eligible=enabled&&month==='2026-10'&&auth.status==='ready'&&auth.storeId==='d7500000-0000-4000-8000-000000000009'&&!!auth.userId;
 const [attempt,setAttempt]=useState(0),[state,setState]=useState<{key:string;sources:AcceptedPrivateCashSources|null;loading:boolean}>({key:'',sources:null,loading:false});
 const key=JSON.stringify([eligible,auth.status,auth.userId,auth.storeId,auth.revision,month,attempt]),active=useRef(key);active.current=key;
 useLayoutEffect(()=>{const abort=new AbortController();let stopped=false;const update=(sources:AcceptedPrivateCashSources|null,loading:boolean)=>{if(!stopped&&active.current===key)setState({key,sources,loading});};
  if(!eligible){update(null,false);return()=>abort.abort();}update(null,true);
  const timeout=setTimeout(()=>{update(null,false);abort.abort();},20000);
  void readPrivateCashSources(auth.storeId!, (path,query,signal)=>reviewedReportingRequest(path,query,signal,auth.userId,()=>supabase.auth.getSession()),abort.signal).then(s=>{if(!abort.signal.aborted)update(s,false);}).catch(()=>update(null,false)).finally(()=>clearTimeout(timeout));
  return()=>{stopped=true;clearTimeout(timeout);abort.abort();};
 },[key]);
 return {sources:eligible&&state.key===key?state.sources:null,loading:eligible&&(state.key!==key||state.loading),retry:()=>{if(eligible)setAttempt(n=>n+1);}};
}
