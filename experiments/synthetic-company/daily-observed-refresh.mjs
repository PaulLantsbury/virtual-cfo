/** Bounded derived-only refresh. Never invokes the full generator or financial append. */
import {createRequire} from 'node:module';
import {profitEvidenceDigest as digest} from '../financial-v1/profit-evidence-reader.mjs';
import {addDays} from './generator.mjs';
import {operatorClientConfig,operatorSessionRole,validateOperatorBinding,OPERATOR_CLOCK_SQL} from './daily-operator.mjs';
import {selectReviewedDay} from './daily-programme.mjs';
import {checkDailyPreparedCapability} from './daily-prepared-preflight.mjs';
export const OBSERVED_LIMITS=Object.freeze({processMs:60000,statementMs:15000,queryMs:20000,cleanupMs:3000,maxBytes:2097152,maxNewDays:17});
export const OBSERVED_BASE=Object.freeze({storeId:'d7500000-0000-4000-8000-000000000009',edition:'synthetic-history-v2-2026-11',sourceGeneration:'1320',throughDay:'2026-12-02',bodyHash:'7ea514bcbe69d198c7400b27e5b2ee59bc44c630491f5175517fbc9ed17d1c72',daysHash:'ac19e68a18326fd650b4dbc5e82a34198a84bf2b517742e57a667beda40b8be4',prefixEventCount:97851,ceiling:'2026-12-19'});
const ensure=(x,m)=>{if(!x)throw Error(m);};
const generation=x=>typeof x==='string'&&/^[1-9]\d{0,15}$/.test(x);
const sha=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
/** Input comes only from the reviewed read-only RPC. Runtime retains accepted
 * rows and reads at most17 new days, rather than rebuilding two years. */
export function compileObservedRefresh(input,{now=new Date()}={}){
 ensure(now instanceof Date&&Number.isFinite(+now),'observed-clock-required');
 ensure(input&&Buffer.byteLength(JSON.stringify(input))<=OBSERVED_LIMITS.maxBytes,'observed-input-bound');
 const {previous:p,checkpoint:c,days}=input;
 ensure(p&&c&&Array.isArray(days)&&days.length<=OBSERVED_LIMITS.maxNewDays,'observed-input-shape');
 ensure(generation(p.sourceGeneration)&&BigInt(p.sourceGeneration)>=BigInt(OBSERVED_BASE.sourceGeneration)&&generation(c.sourceGeneration)&&c.preparedGeneration===c.sourceGeneration&&BigInt(c.sourceGeneration)>=BigInt(p.sourceGeneration),'observed-generation-mismatch');
 ensure(c.storeId===OBSERVED_BASE.storeId&&c.edition===OBSERVED_BASE.edition&&c.programmeCeiling===OBSERVED_BASE.ceiling&&c.throughDay>=p.throughDay&&c.throughDay<=OBSERVED_BASE.ceiling,'observed-finite-source-required');
 ensure(sha(p.bodyHash)&&digest(p.body)===p.bodyHash&&p.body.source.sourceGeneration===p.sourceGeneration&&p.body.scope.to===p.throughDay&&p.body.source.throughDay===p.throughDay&&p.body.scope.storeId===c.storeId&&p.body.scope.currency==='GBP'&&p.body.scope.timezone==='Europe/London'&&p.body.scope.from==='2026-11-01'&&p.body.source.edition===OBSERVED_BASE.edition&&p.body.source.anchor==='2024-11-01'&&Date.parse(p.body.observedAt)<=+now,'accepted-observed-body-differs');
 ensure(Array.isArray(p.body.days)&&p.body.days.length>=32&&p.body.days.length<=49&&digest(p.body.days.slice(0,32))===OBSERVED_BASE.daysHash,'accepted-observed-prefix-differs');
 if(p.sourceGeneration===OBSERVED_BASE.sourceGeneration)ensure(p.bodyHash===OBSERVED_BASE.bodyHash,'initial-observed-body-differs');
 ensure(p.throughDay===addDays('2026-11-01',p.body.days.length-1)&&Number.isSafeInteger(c.anchorEventCount)&&c.anchorEventCount>=OBSERVED_BASE.prefixEventCount,'observed-anchor-proof-required');
 if(c.throughDay===p.throughDay){ensure(days.length===0,'observed-unchanged-extra-days');return {state:'unchanged',sourceGeneration:p.sourceGeneration,throughDay:p.throughDay,bodyHash:p.bodyHash,newDays:0};}
 ensure(BigInt(c.sourceGeneration)>BigInt(p.sourceGeneration)&&days.length>0,'new-observed-generation-required');
 let through=p.throughDay,bank=p.body.days.at(-1).cash.closingBankPence;
 for(const d of days){
  ensure(d.day===addDays(through,1)&&d.row?.date===d.day&&Array.isArray(d.eventPairs)&&d.eventPairs.length<=2000,'observed-day-gap-or-bound');
  ensure(d.eventPairs.every((pair,i)=>Array.isArray(pair)&&pair.length===2&&typeof pair[0]==='string'&&pair[0].length<=200&&sha(pair[1])&&(i===0||d.eventPairs[i-1][0]<pair[0])),'observed-event-proof-invalid');
  ensure(d.row.sourceEventCount===d.eventPairs.length&&d.row.sourceEventHash===digest(d.eventPairs),'observed-event-proof-differs');
  ensure(d.row.cash.openingBankPence===bank&&Number.isSafeInteger(d.row.cash.closingBankPence)&&d.row.cash.openingBankPence+d.row.cash.bankMovementPence===d.row.cash.closingBankPence,'observed-cash-continuity');
  through=d.day;bank=d.row.cash.closingBankPence;
 }
 ensure(through===c.throughDay&&through<now.toLocaleDateString('en-CA',{timeZone:'Europe/London'}),'completed-observed-day-required');
 const body=structuredClone(p.body);body.days.push(...structuredClone(days.map(d=>d.row)));body.scope.to=through;body.source.sourceGeneration=c.sourceGeneration;body.source.throughDay=through;body.source.sourceEventManifestHash=digest(body.days.map(r=>({date:r.date,eventCount:r.sourceEventCount,eventHash:r.sourceEventHash})));body.observedAt=now.toISOString();
 ensure(body.days.length<=49,'observed-body-bound');
 return {state:'prepared',body,bodyHash:digest(body),proof:{previousGeneration:p.sourceGeneration,previousBodyHash:p.bodyHash,anchorEventCount:c.anchorEventCount,days:days.map(d=>({date:d.day,eventPairs:d.eventPairs}))},sourceGeneration:c.sourceGeneration,throughDay:through,newDays:days.length};
}
const require=createRequire(new URL('../../artifacts/api-server/package.json',import.meta.url));
const nativeClient=b=>{ensure(process.versions.node==='24.22.3','reviewed-node-required');const {Client}=require('pg');return new Client({...operatorClientConfig(b),application_name:'night-scout-daily-observed-refresh-v1',connectionTimeoutMillis:5000,statement_timeout:OBSERVED_LIMITS.statementMs,query_timeout:OBSERVED_LIMITS.queryMs});};
export async function refreshObservedAfterPrepared({binding,receipt,preparedRefresh}={}, {createClient=nativeClient,preflight=checkDailyPreparedCapability,processMs=OBSERVED_LIMITS.processMs}={}){
 let client,timer,expired=false,clientFailed=false,publishing=false,confirmed=false;
 try{
  ensure(receipt?.mode==='append'&&['committed-reconciled','already-recorded-inspect'].includes(receipt.state)&&receipt.mutationAttempted===(receipt.state==='committed-reconciled'),'known-financial-receipt-required');
  ensure(preparedRefresh?.state==='prepared-refresh-confirmed'&&preparedRefresh.day===receipt.day&&preparedRefresh.financialPublicationKnown===true&&preparedRefresh.financialAppendRepeated===false&&generation(preparedRefresh.sourceGeneration),'confirmed-prepared-refresh-required');
  validateOperatorBinding(binding);ensure(binding.expected?.observedRefresh?.reviewAccepted===true&&binding.appendApproved===true,'reviewed-observed-capability-required');
  binding=structuredClone(binding);receipt=structuredClone(receipt);preparedRefresh=structuredClone(preparedRefresh);
  ensure(Number.isInteger(processMs)&&processMs>0&&processMs<=OBSERVED_LIMITS.processMs,'observed-deadline-invalid');
  client=createClient(binding);client.on?.('error',()=>{clientFailed=true;});
  const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>{expired=true;void client.end().catch(()=>{});reject(Error('deadline'));},processMs);});
  const work=async()=>{
   await client.connect();await client.query("SELECT set_config('search_path','pg_catalog',false),set_config('statement_timeout','15000',false),set_config('lock_timeout','5000',false),set_config('idle_in_transaction_session_timeout','10000',false),set_config('default_transaction_read_only','on',false)");
   const identity=(await client.query('SELECT current_user AS current_role,session_user AS session_role')).rows[0];ensure(identity?.current_role===operatorSessionRole(binding)&&identity.session_role===operatorSessionRole(binding),'observed-login-differs');
   const transaction=async(readOnly,fn)=>{ensure(!expired&&!clientFailed,'observed-session-unavailable');await client.query(readOnly?'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY':'BEGIN READ WRITE');try{ensure(!expired&&!clientFailed,'observed-session-unavailable');const result=await fn();ensure(!expired&&!clientFailed,'observed-session-unavailable');await client.query('COMMIT');ensure(!expired&&!clientFailed,'observed-session-unavailable');return result;}catch(e){try{await client.query('ROLLBACK');}catch{}throw e;}};
   await transaction(true,()=>preflight(client,binding));
   await client.query("SELECT set_config('role',$1,false)",['daily_prepared_refresh']);
   const effective=(await client.query('SELECT current_user AS current_role,session_user AS session_role')).rows[0];ensure(effective?.current_role==='daily_prepared_refresh'&&effective.session_role===operatorSessionRole(binding),'observed-effective-role-differs');
   const clock=async()=>{const r=(await client.query(OPERATOR_CLOCK_SQL)).rows[0];ensure(r&&r.london_hour===2&&r.london_minute>=0&&r.london_minute<=14&&r.cutoff===receipt.day&&addDays(r.cutoff,1)===r.london_day&&selectReviewedDay(binding.programme,r.london_day)?.day===receipt.day,'observed-outside-finite-window');return new Date(r.server_now);};
   const start=await clock();const input=await transaction(true,async()=>{const rows=(await client.query('SELECT finance_observed_supplement_v1.daily_refresh_input() AS input')).rows;ensure(rows.length===1,'observed-input-missing');return rows[0].input;});
   ensure(input.checkpoint.sourceGeneration===preparedRefresh.sourceGeneration&&input.checkpoint.throughDay===receipt.day,'observed-prepared-source-changed');
   const bundle=compileObservedRefresh(input,{now:start});if(bundle.state==='unchanged')return {...bundle,state:'observed-refresh-confirmed',publication:'unchanged',financialPublicationKnown:true,financialAppendRepeated:false};
   await transaction(true,()=>preflight(client,binding));await clock();
   const result=await transaction(false,async()=>{publishing=true;const rows=(await client.query('SELECT finance_observed_supplement_v1.publish_daily($1::jsonb,$2::text,$3::jsonb) AS result',[JSON.stringify(bundle.body),bundle.bodyHash,JSON.stringify(bundle.proof)])).rows;ensure(rows.length===1,'observed-publication-missing');return rows[0].result;});
   ensure(['published','unchanged'].includes(result?.state)&&result.bodyHash===bundle.bodyHash&&result.sourceGeneration===bundle.sourceGeneration,'observed-publication-not-confirmed');confirmed=true;
   return {state:'observed-refresh-confirmed',publication:result.state,sourceGeneration:bundle.sourceGeneration,throughDay:bundle.throughDay,bodyHash:bundle.bodyHash,newDays:bundle.newDays,financialPublicationKnown:true,financialAppendRepeated:false};
  };
  return await Promise.race([work(),deadline]);
 }catch{const e=new Error('observed-refresh-stopped');e.operatorErrorClass=expired?'observed-refresh-deadline':publishing&&!confirmed?'observed-refresh-outcome-inspect-independently':'observed-refresh-refused';e.observedOutcomeUnknown=publishing&&!confirmed;e.observedPublicationAttempted=publishing;throw e;}
 finally{clearTimeout(timer);if(client){let close;try{await Promise.race([client.end().catch(()=>{}),new Promise(r=>{close=setTimeout(r,OBSERVED_LIMITS.cleanupMs);})]);}finally{clearTimeout(close);}}}
}
