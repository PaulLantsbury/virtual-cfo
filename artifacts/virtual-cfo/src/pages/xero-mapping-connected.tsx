import {useEffect,useMemo,useSyncExternalStore} from 'react';
import XeroMappingPrototype from './xero-mapping-prototype';
import {createMappingJourney,type MappingPort} from '../lib/xeroMappingJourney';
import type {MappingScope} from '../../../../experiments/xero/mapping-service-model.mjs';
/** Local composition only; App and the live saved-mapping reader do not mount this editor. */
export default function XeroMappingConnected({port,scope,codes={},authenticated=false}:{port:MappingPort;scope:MappingScope;codes?:Readonly<Record<string,string>>;authenticated?:boolean}){
 const journey=useMemo(()=>createMappingJourney(port),[port]);const state=useSyncExternalStore(journey.subscribe,journey.getSnapshot);
 useEffect(()=>{void journey.load(scope);return()=>journey.dispose();},[journey,scope.storeId,scope.connectionId]);
 if(!state.directory||state.directory.storeId!==scope.storeId||state.directory.connectionId!==scope.connectionId)return <main className="min-h-screen bg-[#0b192c] p-9 text-slate-100"><p role={state.error?'alert':'status'}>{state.error||'Loading accounts…'}</p></main>;
 const d=state.directory;const key=JSON.stringify([d.storeId,d.connectionId,d.tenantId,d.revision,d.previousVersionId]);
 return <XeroMappingPrototype key={key} authenticated={authenticated} scopeKey={key} accounts={d.accounts.map(a=>({...a,code:a.code??codes[a.id]??''}))} initialMapping={state.history.at(-1)?.mapping.summary} history={state.history} busy={state.busy} onConfirm={mapping=>journey.confirm(mapping)}/>;
}
