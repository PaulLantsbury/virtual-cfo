import {useEffect,useMemo,useState} from 'react';
import {useAuth} from '@/lib/auth/AuthProvider';
import {AppLayout} from '@/components/layout/AppLayout';
import XeroMappingConnected from './xero-mapping-connected';
import {createAuthenticatedSummaryMappingPort} from '../lib/xeroSummaryMappingApi';
import type {MappingScope} from '../../../../experiments/xero/mapping-service-model.mjs';
/** Real authenticated transport only. No fictional model or provider refresh fallback. */
export default function XeroSummaryMapping(){
 const auth=useAuth();const api=useMemo(()=>createAuthenticatedSummaryMappingPort(),[]);
 const key=JSON.stringify([auth.status,auth.userId,auth.storeId,auth.revision]);
 const [state,setState]=useState<{key:string;scope:MappingScope|null;error:boolean}>({key:'',scope:null,error:false});
 useEffect(()=>{let active=true;setState({key,scope:null,error:false});if(auth.status==='ready'&&auth.storeId){const storeId=auth.storeId;void api.context(storeId).then(d=>{if(active)setState({key,scope:{storeId,connectionId:d.connectionId},error:false});}).catch(()=>{if(active)setState({key,scope:null,error:true});});}return()=>{active=false;};},[key,api]);
 const ready=state.key===key&&auth.status==='ready'&&state.scope;
 return <AppLayout showMonitoring={false}>{ready?<XeroMappingConnected key={key} port={api.port} scope={ready} authenticated/>:<section className="rounded-2xl border bg-card p-6"><h1 className="text-xl font-semibold">Xero P&amp;L mapping</h1><p role={state.key===key&&state.error?'alert':'status'} className="mt-3 text-muted-foreground">{state.key===key&&state.error?'Saved Xero accounts need review before mapping is available.':'Checking saved Xero accounts…'}</p></section>}</AppLayout>;
}
