import {createClient} from '@supabase/supabase-js';
import {parseSummaryDirectory,parseSummaryHistory,parseSummaryView,mappingUuid} from './xero-summary-mapping-wire.ts';
import type {XeroSummaryMappingDependencies,SummaryMappingIdentity} from '../routes/xero-summary-mapping.ts';
const PROJECT='bioalckltvkhlczusdvl';const unavailable=()=>Error('Xero mapping unavailable');
export function createXeroSummaryMappingRuntime(env:NodeJS.ProcessEnv,deps:{createAuthClient?:typeof createClient;fetchImpl?:typeof fetch}={}):XeroSummaryMappingDependencies|undefined{
 if(env.NIGHT_SCOUT_XERO_SUMMARY_MAPPING_ENABLED!=='true')return undefined;
 const url=env.NIGHT_SCOUT_REVIEW_AUTH_URL??env.VITE_SUPABASE_URL,key=env.NIGHT_SCOUT_REVIEW_PUBLIC_KEY??env.VITE_SUPABASE_ANON_KEY;
 const owner=env.NIGHT_SCOUT_XERO_STAGING_OWNER_ID,store=env.NIGHT_SCOUT_XERO_STAGING_STORE_ID;
 if(env.NIGHT_SCOUT_RUNTIME_ENV!=='staging'||env.NIGHT_SCOUT_XERO_STAGING_PROJECT_REF!==PROJECT||url!==`https://${PROJECT}.supabase.co`||typeof key!=='string'||key.length<20||!mappingUuid(owner)||!mappingUuid(store))throw unavailable();
 const fetchImpl=deps.fetchImpl??fetch;const boundedAuthFetch:typeof fetch=(input,init)=>fetchImpl(input,{...init,signal:init?.signal?AbortSignal.any([init.signal,AbortSignal.timeout(10_000)]):AbortSignal.timeout(10_000)});
 const auth=(deps.createAuthClient??createClient)(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:boundedAuthFetch}});const tokens=new WeakMap<object,string>();
 async function rpc(identity:SummaryMappingIdentity,name:string,args:Record<string,unknown>){const token=tokens.get(identity);tokens.delete(identity);if(!token)throw unavailable();
  const response=await fetchImpl(`${url}/rest/v1/rpc/${name}`,{method:'POST',redirect:'error',headers:{apikey:key,authorization:`Bearer ${token}`,'content-type':'application/json',accept:'application/json'},body:JSON.stringify(args),signal:AbortSignal.timeout(10_000)}).catch(()=>{throw unavailable();});
  if(!response.ok||!response.body||Number(response.headers.get('content-length'))>1048576)throw unavailable();const reader=response.body.getReader(),chunks:Uint8Array[]=[];let total=0;try{while(true){const p=await reader.read();if(p.done)break;total+=p.value.byteLength;if(total>1048576){await reader.cancel();throw unavailable();}chunks.push(p.value);}}finally{reader.releaseLock();}try{return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown;}catch{throw unavailable();}
 }
 return {
  authenticate:async authorization=>{const token=authorization.replace(/^Bearer\s+/i,'');const {data,error}=await auth.auth.getUser(token);if(error||!mappingUuid(data?.user?.id))throw unavailable();const identity=Object.freeze({userId:data.user.id});tokens.set(identity,token);return identity;},
  context:async(identity,storeId)=>{const raw=await rpc(identity,'xero_summary_mapping_directory',{p_store_id:storeId,p_connection_id:null});if(!raw||typeof raw!=='object'||!('connectionId' in raw)||!mappingUuid(raw.connectionId))throw unavailable();const value=parseSummaryDirectory(raw,{storeId,connectionId:raw.connectionId});if(!value)throw unavailable();return value;},
  directory:async(identity,scope)=>{const value=parseSummaryDirectory(await rpc(identity,'xero_summary_mapping_directory',{p_store_id:scope.storeId,p_connection_id:scope.connectionId}),scope);if(!value)throw unavailable();return value;},
  history:async(identity,scope)=>{const value=parseSummaryHistory(await rpc(identity,'xero_summary_mapping_history',{p_store_id:scope.storeId,p_connection_id:scope.connectionId}),scope);if(!value)throw unavailable();return value;},
  confirm:async(identity,command)=>{if(identity.userId!==owner||command.storeId!==store){tokens.delete(identity);throw unavailable();}const value=parseSummaryView(await rpc(identity,'xero_summary_mapping_confirm',{p_store_id:command.storeId,p_connection_id:command.connectionId,p_effective_from:command.effectiveFrom,p_mapping:command.mapping}),{storeId:command.storeId,connectionId:command.connectionId});if(!value)throw unavailable();return value;}
 };
}
