import {parseSummaryDirectory,parseSummaryHistory,parseSummaryView,validMappingScope,mappingUuid} from '../../../../experiments/xero/summary-mapping-wire.ts';
import {summaryMappingAdapter} from '../../../../experiments/xero/summary-mapping-adapter.ts';
import type {MappingPort} from './xeroMappingJourney.ts';
export type SummaryTransportDependencies={fetcher?:typeof fetch;accessToken?:()=>Promise<string>};
async function accessToken(){const {supabase}=await import('./supabase.ts');const {data,error}=await supabase.auth.getSession();const s=data.session;if(error||!s?.access_token||!s.expires_at||s.expires_at*1000<=Date.now())throw Error('Mapping sign-in required');return s.access_token;}
export function createAuthenticatedSummaryMappingPort(deps:SummaryTransportDependencies={}):{port:MappingPort;context:(storeId:string)=>ReturnType<MappingPort['directory']>}{
 async function request(path:string,body?:unknown){
  const token=await (deps.accessToken??accessToken)();if(typeof token!=='string'||!token.length||token.length>8192||/[\s,]/.test(token))throw Error('Mapping sign-in required');
  const response=await (deps.fetcher??fetch)(`/api/xero/summary-mapping/${path}`,{method:body?'POST':'GET',credentials:'include',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15_000),headers:{accept:'application/json',authorization:`Bearer ${token}`,...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
  if(!response.ok||!response.body||Number(response.headers.get('content-length'))>1048576)throw Error(body?'Mapping outcome requires review':'Mapping unavailable');
  const reader=response.body.getReader();let bytes=0;const chunks:Uint8Array[]=[];try{while(true){const p=await reader.read();if(p.done)break;bytes+=p.value.byteLength;if(bytes>1048576){await reader.cancel();throw Error('Mapping unavailable');}chunks.push(p.value);}}finally{reader.releaseLock();}
  const joined=new Uint8Array(bytes);let offset=0;for(const c of chunks){joined.set(c,offset);offset+=c.length;}try{return JSON.parse(new TextDecoder().decode(joined)) as unknown;}catch{throw Error('Mapping unavailable');}
 }
 const query=(scope:Parameters<MappingPort['directory']>[0])=>{if(!validMappingScope(scope))throw Error('Mapping unavailable');return `storeId=${encodeURIComponent(scope.storeId)}&connectionId=${encodeURIComponent(scope.connectionId)}`;};
 return {context:async storeId=>{if(!mappingUuid(storeId))throw Error('Mapping unavailable');const raw=await request(`context?storeId=${encodeURIComponent(storeId)}`);if(!raw||typeof raw!=='object'||!('connectionId' in raw)||!mappingUuid(raw.connectionId))throw Error('Mapping unavailable');const value=parseSummaryDirectory(raw,{storeId,connectionId:raw.connectionId});if(!value)throw Error('Mapping unavailable');return value;},port:{
  directory:async scope=>{const value=parseSummaryDirectory(await request(`directory?${query(scope)}`),scope);if(!value)throw Error('Mapping unavailable');return value;},
  history:async scope=>{const value=parseSummaryHistory(await request(`history?${query(scope)}`),scope);if(!value)throw Error('Mapping unavailable');return value;},
  confirm:async command=>{if(!summaryMappingAdapter.validCommand(command))throw Error('Mapping review required');const scope={storeId:command.storeId,connectionId:command.connectionId};const value=parseSummaryView(await request('confirm',command),scope);if(!value||value.mapping.directoryRevision!==command.mapping.directoryRevision||value.mapping.previousVersionId!==command.mapping.previousVersionId||JSON.stringify([...value.mapping.summary.lines].sort((a,b)=>a.line.localeCompare(b.line)).map(l=>({...l,accountIds:[...l.accountIds].sort()})))!==JSON.stringify([...command.mapping.summary.lines].sort((a,b)=>a.line.localeCompare(b.line)).map(l=>({...l,accountIds:[...l.accountIds].sort()})))||value.effectiveFrom!==command.effectiveFrom)throw Error('Mapping outcome requires review');return value;}
 }};
}
