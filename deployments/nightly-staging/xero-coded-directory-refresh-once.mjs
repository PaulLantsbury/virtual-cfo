/** Offline preparation only. No CLI, environment defaults, or implicit networking. */
import {createHash} from 'node:crypto';
import {readStagingXeroWorkerConfig} from './xero-worker.mjs';
import {assertPinnedXeroConnection,assertPinnedXeroOrganisation,decryptStagingEnvelope,encryptStagingEnvelope,hasRequiredXeroScopes,refreshXeroCredential} from './xero-refresh-runtime.mjs';
import {parseSummaryDirectoryCapture} from '../../experiments/xero/summary-directory-capture.mjs';
import {CODED_CAPTURE_CONTRACT} from './xero-coded-directory-contract.mjs';
export const DIRECTORY_REVISION='xero-coded-directory-once-20261211-v1';
const ensure=value=>{if(!value)throw Error('Directory refresh unavailable');};
const uuid=value=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
const endpoints=new Set(['https://identity.xero.com/connect/token','https://api.xero.com/connections','https://api.xero.com/api.xro/2.0/Organisation','https://api.xero.com/api.xro/2.0/Accounts']);
export function directoryDigest(accounts){return createHash('sha256').update(JSON.stringify(accounts)).digest('hex');}
export function createCodedDirectoryRefreshOnce({env,query,fetchImpl,approval}={}){
 const config=readStagingXeroWorkerConfig(env);const a=approval&&Object.freeze(Object.fromEntries(['revision','credentialRenewalApproved','operation','connectionId','mappingVersionId','tenantId','storeId','expectedCredentialVersion','expiresAt'].map(k=>[k,approval[k]])));
 ensure(typeof query==='function'&&typeof fetchImpl==='function'&&a?.revision===DIRECTORY_REVISION&&a.credentialRenewalApproved===true&&a.operation==='directory-only'&&[a.connectionId,a.mappingVersionId,a.tenantId,a.storeId].every(uuid)&&Number.isInteger(a.expectedCredentialVersion)&&a.expectedCredentialVersion>0);
 const deadline=Date.parse(a.expiresAt);ensure(Number.isFinite(deadline)&&deadline>Date.now()&&deadline-Date.now()<=900_000);
 let used=false;
 const rpc=async(sql,args)=>(await query(sql,args)).rows;
 const request=(url,options)=>{ensure(endpoints.has(String(url))&&Date.now()<deadline);return fetchImpl(url,{...options,signal:AbortSignal.timeout(30_000)});};
 return async()=>{
  ensure(!used);used=true;let phase='preflight',plain,lease,version=a.expectedCredentialVersion,rotationUncertain=false;
  try{
   ensure(Date.now()<deadline);
   const jobs=await rpc('SELECT * FROM xero_v1.worker_get_single_connection_preflight_job()',[]);
   ensure(jobs.length===1&&jobs[0].connection_id===a.connectionId&&jobs[0].mapping_version_id===a.mappingVersionId);
   const rows=await rpc('SELECT * FROM xero_v1.worker_get_refresh_context($1,$2)',[a.connectionId,a.mappingVersionId]);const row=rows[0];
   ensure(rows.length===1&&row.connection_id===a.connectionId&&row.mapping_version_id===a.mappingVersionId&&row.tenant_id===a.tenantId&&row.version===version&&row.key_version===config.envelopeKeyVersion&&row.algorithm==='AES-256-GCM'&&row.lease_expires_at===null&&Buffer.isBuffer(row.ciphertext)&&Buffer.isBuffer(row.encrypted_dek));
   const pinned={connectionId:a.connectionId,tenantId:a.tenantId,keyVersion:row.key_version,ciphertext:row.ciphertext,encryptedDek:row.encrypted_dek};
   const acquired=await rpc('SELECT xero_v1.worker_acquire_refresh_lease($1,$2,$3) AS lease_expires_at',[a.connectionId,version,300]);
   ensure(acquired.length===1&&acquired[0].lease_expires_at);lease=acquired[0].lease_expires_at;
   // Reserve 30s provider + existing 30s database statement budget + 5s margin.
   const leaseDeadline=lease instanceof Date?lease.valueOf():typeof lease==='string'?Date.parse(lease):NaN;
   ensure(Number.isFinite(leaseDeadline)&&leaseDeadline-Date.now()>=65_000);
   plain=decryptStagingEnvelope(env.NIGHT_SCOUT_XERO_ENVELOPE_MASTER_KEY,pinned);phase='renewal';rotationUncertain=true;
   ensure(leaseDeadline-Date.now()>=65_000&&deadline-Date.now()>30_000);
   const fresh=await refreshXeroCredential({refreshToken:plain,clientId:env.NIGHT_SCOUT_XERO_CLIENT_ID,clientSecret:env.NIGHT_SCOUT_XERO_CLIENT_SECRET,fetchImpl:request});plain.fill(0);
   const next=encryptStagingEnvelope(env.NIGHT_SCOUT_XERO_ENVELOPE_MASTER_KEY,pinned,fresh.refreshToken);phase='rotation';rotationUncertain=true;
   const rotated=await rpc('SELECT xero_v1.worker_store_refresh_envelope_leased($1,$2,$3,$4,$5,$6,$7,$8) AS rotated',[a.connectionId,next.ciphertext,next.encryptedDek,pinned.keyVersion,'AES-256-GCM',version,version+1,lease]);
   ensure(rotated.length===1&&rotated[0].rotated===true);version++;rotationUncertain=false;ensure(hasRequiredXeroScopes(fresh.scope));
   phase='connection';await assertPinnedXeroConnection({accessToken:fresh.accessToken,tenantId:a.tenantId,fetchImpl:request});
   phase='organisation';await assertPinnedXeroOrganisation({accessToken:fresh.accessToken,tenantId:a.tenantId,fetchImpl:request});
   phase='directory';const response=await request('https://api.xero.com/api.xro/2.0/Accounts',{method:'GET',redirect:'error',headers:{authorization:`Bearer ${fresh.accessToken}`,'xero-tenant-id':a.tenantId,accept:'application/json'}});
   ensure(response.status===200&&response.ok&&response.body?.getReader&&!response.headers.has('content-range')&&Number(response.headers.get('content-length')??0)<=1_048_576);const reader=response.body.getReader(),chunks=[];let size=0;
   try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>1_048_576){await reader.cancel();throw Error();}chunks.push(value);}}finally{reader.releaseLock();}
   const accounts=[...parseSummaryDirectoryCapture(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks))))];
   ensure(accounts.length>0&&accounts.length<=1000&&accounts.every(x=>x.type.length<=64&&x.status.length<=64));accounts.sort((x,y)=>x.id<y.id?-1:x.id>y.id?1:0);
   const snapshot=Object.freeze({kind:'fresh_provider_coded_directory',capture:Object.freeze({contract:CODED_CAPTURE_CONTRACT,unfiltered:true,bodyComplete:true,responseBytes:size,accountCount:accounts.length}),connectionId:a.connectionId,tenantId:a.tenantId,storeId:a.storeId,retrievedAt:new Date().toISOString(),sha256:directoryDigest(accounts),accounts:Object.freeze(accounts)});
   ensure(Date.now()<deadline);phase='release';const released=await rpc('SELECT xero_v1.worker_release_refresh_lease($1,$2,$3) AS released',[a.connectionId,version,lease]);ensure(released.length===1&&released[0].released===true);lease=null;
   return snapshot;
  }catch{throw Error(`Directory refresh stopped (${phase}); no automatic retry${rotationUncertain?'; credential outcome uncertain':''}`);}
  finally{plain?.fill(0);/* Failed attempts leave the bounded lease for reconciliation/expiry, never replay renewal or accounting selection. */}
 };
}
