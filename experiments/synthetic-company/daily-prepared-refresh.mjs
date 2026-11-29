/** Reviewed-source proposal only. No CLI, scheduler, binding discovery or retries.
 * The Render wrapper invokes this only after the ordinary daily operator has
 * returned a confirmed append/already-recorded receipt and closed its client. */
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {operatorClientConfig,operatorSessionRole,validateOperatorBinding,OPERATOR_CLOCK_SQL} from './daily-operator.mjs';
import {addDays} from './generator.mjs';
import {selectReviewedDay,validateDailyProgramme} from './daily-programme.mjs';
export const PREPARED_REFRESH_LIMITS=Object.freeze({processMs:180000,connectionMs:5000,statementMs:60000,queryMs:65000,cleanupMs:3000});
export const PREPARED_SOURCE_MANIFEST_SHA256='59d6b9839475a607691b8ef4cf25116c5fd6e557c20c78c77bb72dbacad42c36';
export const PREPARED_SOURCE_WEBSITE='f34bb12982b7089d42e56f88a8b22cf1dd00c25a';
const SETTINGS_SQL="SELECT set_config('search_path','pg_catalog',false),set_config('statement_timeout','60000',false),set_config('lock_timeout','5000',false),set_config('idle_in_transaction_session_timeout','10000',false),set_config('default_transaction_read_only','on',false)";
const closure=new URL('../../deployments/synthetic-daily/prepared-source/',import.meta.url);
const require=createRequire(new URL('../../artifacts/api-server/package.json',import.meta.url));
const ensure=(ok,code)=>{if(!ok){const e=new Error(code);e.operatorErrorClass='prepared-refresh-refused';throw e;}};
const digest=x=>createHash('sha256').update(x).digest('hex');
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===keys.split(',').sort().join(',');
/** Exact approved copied closure only; never replaces old feed financial files. */
export async function verifyPreparedSourceClosure({read=readFile,base=closure}={}){
 const bytes=await read(new URL('MANIFEST.json',base));ensure(bytes.length<=32768&&digest(bytes)===PREPARED_SOURCE_MANIFEST_SHA256,'prepared-source-manifest-differs');
 const manifest=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));ensure(exact(manifest,'contract,websiteBase,files')&&manifest.contract==='daily-prepared-source-closure-v1'&&manifest.websiteBase===PREPARED_SOURCE_WEBSITE&&manifest.files&&Object.getPrototypeOf(manifest.files)===Object.prototype,'prepared-source-manifest-invalid');
 const files=Object.entries(manifest.files);ensure(files.length===34,'prepared-source-closure-size-differs');let total=0;
 for(const [path,hash]of files){ensure(/^(experiments|lib)\/[A-Za-z0-9_./-]+\.(mjs|sql)$/.test(path)&&!path.split('/').some(p=>p==='.'||p==='..'||p==='')&&/^[a-f0-9]{64}$/.test(hash),'prepared-source-path-invalid');const value=await read(new URL(path,base));total+=value.length;ensure(value.length<=1048576&&total<=1048576&&digest(value)===hash,'prepared-source-file-differs');}
 return {state:'prepared-source-verified',files:files.length,websiteVersion:PREPARED_SOURCE_WEBSITE};
}
const nativeClient=binding=>{ensure(process.versions.node==='24.22.3','reviewed-node-24.22.3-required');const {Client}=require('pg');return new Client({...operatorClientConfig(binding),application_name:'night-scout-daily-prepared-refresh-v1',connectionTimeoutMillis:PREPARED_REFRESH_LIMITS.connectionMs,statement_timeout:PREPARED_REFRESH_LIMITS.statementMs,query_timeout:PREPARED_REFRESH_LIMITS.queryMs});};
const defaultPrepare=async(...args)=>(await import('../../deployments/synthetic-daily/prepared-source/experiments/synthetic-company/prepared-reporting-refresh.mjs')).prepareReportingSet(...args);
const defaultPublish=async(...args)=>(await import('../../deployments/synthetic-daily/prepared-source/experiments/synthetic-company/prepared-reporting-refresh.mjs')).publishReportingSet(...args);
const defaultPreflight=async(...args)=>(await import('./daily-prepared-preflight.mjs')).checkDailyPreparedCapability(...args);
function trustedClock(row,receipt,binding){
 ensure(row&&Number.isFinite(Date.parse(row.server_now))&&/^\d{4}-\d{2}-\d{2}$/.test(row.london_day)&&/^\d{4}-\d{2}-\d{2}$/.test(row.cutoff)&&addDays(row.cutoff,1)===row.london_day&&row.london_hour===2&&Number.isInteger(row.london_minute)&&row.london_minute>=0&&row.london_minute<=14,'prepared-refresh-outside-reviewed-window');
 ensure(row.cutoff===receipt.day,'prepared-refresh-day-differs');
 const selected=selectReviewedDay(validateDailyProgramme(binding.programme),row.london_day);ensure(selected?.day===receipt.day,'prepared-refresh-outside-reviewed-programme');
 return {now:new Date(row.server_now),londonDay:row.london_day,day:row.cutoff};
}
function initialClock(row,binding){
 ensure(row&&Number.isFinite(Date.parse(row.server_now))&&/^\d{4}-\d{2}-\d{2}$/.test(row.london_day)&&/^\d{4}-\d{2}-\d{2}$/.test(row.cutoff)&&addDays(row.cutoff,1)===row.london_day&&Number.isInteger(row.london_hour)&&row.london_hour>=0&&row.london_hour<24&&Number.isInteger(row.london_minute)&&row.london_minute>=0&&row.london_minute<60,'prepared-initialization-server-clock-required');
 const pin=binding.expected.preparedRefresh.initialPublication;
 ensure(exact(pin,'sourceGeneration,throughDay')&&typeof pin.sourceGeneration==='string'&&/^[1-9]\d{0,18}$/.test(pin.sourceGeneration)&&BigInt(pin.sourceGeneration)<=9223372036854775807n&&/^\d{4}-\d{2}-\d{2}$/.test(pin.throughDay)&&addDays(pin.throughDay,0)===pin.throughDay&&pin.throughDay>=binding.initialThrough&&pin.throughDay<=binding.ceiling&&pin.throughDay<=row.cutoff,'prepared-initialization-reviewed-source-pin-required');
 return {now:new Date(row.server_now),londonDay:row.london_day,day:row.cutoff};
}
const INITIAL_SOURCE_SQL="SELECT g.generation::text source_generation,c.through_day::text through_day,EXISTS(SELECT 1 FROM finance_history_v2.prepared_sets ps WHERE ps.store_id=g.store_id AND ps.source_generation=g.generation) prepared_exists FROM finance_history_v2.source_generations g JOIN finance_history_v2.contracts c USING(store_id) WHERE g.store_id=$1 AND c.profile=$2 AND c.edition=$3 AND c.currency=$4 AND c.timezone=$5 AND c.date_from=$6::date";
/** Dependency injection is for disposable tests only; no runtime flag accepts a
 * clock, SQL, role, timeout, source path or client override. All errors are masked.
 * Financial publication is already known for the daily purpose. Initialisation
 * is a separate approved derived-only purpose and never invokes the operator. */
async function runPreparedRefresh({binding,receipt,purpose}={}, {createClient=nativeClient,verifySource=verifyPreparedSourceClosure,preflight=defaultPreflight,prepare=defaultPrepare,publish=defaultPublish,processMs=PREPARED_REFRESH_LIMITS.processMs}={}){
 const initialPurpose=purpose==='initialize';
 let client,transaction=false,timer,expired=false,publishing=false,refreshSucceeded=false;
 const known=!initialPurpose&&receipt?.mode==='append'&&['committed-reconciled','already-recorded-inspect'].includes(receipt?.state)&&typeof receipt?.mutationAttempted==='boolean'&&(receipt.state==='committed-reconciled'?receipt.mutationAttempted===true:receipt.mutationAttempted===false);
 try{
  ensure(initialPurpose?receipt===undefined:purpose==='daily'&&known,'confirmed-daily-publication-required');validateOperatorBinding(binding);
  ensure((initialPurpose||binding.appendApproved===true)&&binding.programme!==undefined&&binding.expected?.preparedRefresh?.role==='daily_prepared_refresh'&&binding.expected.preparedRefresh.reviewAccepted===true,'reviewed-prepared-refresh-binding-required');
  if(initialPurpose)ensure(binding.expected.preparedRefresh.initialPublication!==undefined,'reviewed-initial-publication-pin-required');
  binding=structuredClone(binding);receipt=receipt===undefined?undefined:structuredClone(receipt);
  ensure(Number.isInteger(processMs)&&processMs>0&&processMs<=PREPARED_REFRESH_LIMITS.processMs,'prepared-refresh-deadline-invalid');
  await verifySource();
  client=createClient(binding);ensure(client&&typeof client.connect==='function'&&typeof client.query==='function'&&typeof client.end==='function','prepared-client-required');client.on?.('error',()=>{});
  const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>{expired=true;void client.end().catch(()=>{});reject(new Error('prepared-refresh-deadline'));},processMs);});
  const work=async()=>{
  await client.connect();await client.query(SETTINGS_SQL);
  const admission=async()=>{
   ensure(!expired&&!transaction,'prepared-refresh-catalogue-state');
   await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');transaction=true;
   try{await client.query('SET LOCAL search_path=pg_catalog');await preflight(client,binding);ensure(!expired,'prepared-refresh-deadline');await client.query('COMMIT');transaction=false;}
   catch(error){if(transaction){try{await client.query('ROLLBACK');}catch{}transaction=false;}throw error;}
  };
  const initial=(await client.query("SELECT current_user AS current_role,session_user AS session_role,current_setting('server_version_num')::int AS server_version")).rows[0];
  ensure(initial?.current_role===operatorSessionRole(binding)&&initial.session_role===operatorSessionRole(binding)&&initial.server_version>=170000&&initial.server_version<180000,'prepared-refresh-exact-pg17-login-required');
  await admission();
  const firstStamp=(await client.query(OPERATOR_CLOCK_SQL)).rows[0],start=initialPurpose?initialClock(firstStamp,binding):trustedClock(firstStamp,receipt,binding);
  await client.query("SELECT set_config('role',$1,false)",[binding.expected.preparedRefresh.role]);
  const effective=(await client.query('SELECT current_user AS current_role,session_user AS session_role')).rows[0];ensure(effective?.current_role===binding.expected.preparedRefresh.role&&effective.session_role===operatorSessionRole(binding),'prepared-refresh-effective-role-differs');
  const db={transaction:async run=>{
   ensure(!expired&&!transaction,'prepared-refresh-transaction-state');
   await client.query('BEGIN READ WRITE');transaction=true;
   try{const result=await run({exec:sql=>client.query(sql),query:(sql,args)=>client.query(sql,args)});ensure(!expired,'prepared-refresh-deadline');await client.query('COMMIT');transaction=false;return result;}
   catch(error){if(transaction){try{await client.query('ROLLBACK');}catch{}transaction=false;}throw error;}
  }};
  const initialSource=async()=>{if(!initialPurpose)return;const rows=(await client.query(INITIAL_SOURCE_SQL,[binding.scope.storeId,binding.scope.profile,binding.scope.edition,binding.scope.currency,binding.scope.timezone,binding.scope.anchor])).rows,pin=binding.expected.preparedRefresh.initialPublication;ensure(rows.length===1&&rows[0].source_generation===pin.sourceGeneration&&rows[0].through_day===pin.throughDay&&rows[0].prepared_exists===false,'prepared-initialization-current-source-differs');};
  await initialSource();
  const identity={storeId:binding.scope.storeId,currency:binding.scope.currency};
  const bundle=await prepare(db,identity,{now:()=>start.now});ensure(!expired,'prepared-refresh-deadline');if(initialPurpose)ensure(bundle.sourceGeneration===binding.expected.preparedRefresh.initialPublication.sourceGeneration,'prepared-initialization-bundle-generation-differs');
  // Fresh authoritative guard and clock before the only publication attempt.
  await admission();
  const freshStamp=(await client.query(OPERATOR_CLOCK_SQL)).rows[0],fresh=initialPurpose?initialClock(freshStamp,binding):trustedClock(freshStamp,receipt,binding);ensure(fresh.londonDay===start.londonDay&&fresh.day===start.day,'prepared-refresh-clock-changed');await initialSource();
  publishing=true;const result=await publish(db,bundle,{now:()=>fresh.now});ensure(!expired&&(initialPurpose?result?.state==='published':['published','unchanged'].includes(result?.state))&&Number.isInteger(result.months)&&result.months>0&&result.months<=120&&result.months===bundle.records?.length&&typeof result.sourceGeneration==='string'&&/^[1-9]\d*$/.test(result.sourceGeneration)&&result.sourceGeneration===bundle.sourceGeneration,'prepared-refresh-publication-not-confirmed');refreshSucceeded=true;
  return initialPurpose?{state:'prepared-initialization-confirmed',purpose:'initialize',publication:result.state,months:result.months,sourceGeneration:result.sourceGeneration,financialAppendAttempted:false}:{state:'prepared-refresh-confirmed',day:receipt.day,publication:result.state,months:result.months,sourceGeneration:result.sourceGeneration,financialPublicationKnown:true,financialAppendRepeated:false};
  };
  return await Promise.race([work(),deadline]);
 }catch{
  const error=new Error('prepared-refresh-stopped');error.operatorErrorClass=expired?'prepared-refresh-deadline':publishing&&!refreshSucceeded?'prepared-refresh-outcome-inspect-independently':'prepared-refresh-refused';error.preparedPurpose=purpose;error.financialPublicationKnown=known;error.mutationAttempted=receipt?.mutationAttempted===true;error.preparedPublicationAttempted=publishing;error.preparedOutcomeUnknown=publishing&&!refreshSucceeded;throw error;
 }finally{
  clearTimeout(timer);
  if(client){
   // Closing the sole connection rolls back any still-open transaction. Never
   // wait on a separate cleanup query beyond the explicit three-second bound.
   let cleanupTimer;try{await Promise.race([client.end().catch(()=>{}),new Promise(resolve=>{cleanupTimer=setTimeout(resolve,PREPARED_REFRESH_LIMITS.cleanupMs);})]);}finally{clearTimeout(cleanupTimer);}
  }
 }
}

/** Only after the ordinary operator has completed and its client is closed. */
export function refreshAfterDailyReceipt(options,deps){return runPreparedRefresh({...options,purpose:'daily'},deps);}
/** Explicit one-off initial derived publication, outside the recurring 02:00 gate.
 * Exact reviewed source generation/horizon are checked twice; no financial append,
 * operator invocation, programme extension or automatic retry is available. */
export function initializePreparedReporting({binding}={},deps){return runPreparedRefresh({binding,purpose:'initialize'},deps);}
