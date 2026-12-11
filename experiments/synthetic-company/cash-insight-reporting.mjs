/** Optional read-only server adapter. No credentials, schemas, grants, writes,
 * publication are created here. Only explicit generate may call its injected model. Candidate provenance is never
 * accepted from the browser; both months share one authorised read snapshot. */
import {cashInsightFactPackPayload} from './cash-insight-factpack.mjs';
import {reviewerAuthenticator} from '../shopify/reviewer-auth.mjs';
import {readPreparedFinancialMonthInTransaction} from './prepared-financial-reader.mjs';
import {readHistoryInTransaction} from './history-reader.mjs';
import {profitEvidenceDigest} from '../financial-v1/profit-evidence-reader.mjs';
import {createCashInsightFactPackCompiler} from './cash-insight-factpack.mjs';
import {prepareCashInsightCommentary,reviewCashInsightCommentary} from './cash-insight-commentary.mjs';
import {RESERVED_SYNTHETIC_IDENTITY as identity} from './staging-payload.mjs';
const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.getPrototypeOf(o)===Object.prototype&&Reflect.ownKeys(o).length===keys.length&&keys.every(k=>{const d=Object.getOwnPropertyDescriptor(o,k);return d&&'value'in d;});
const unavailable=()=>({state:'unavailable',contract:'cash-insight-preview-v2',reason:'Checked Cash commentary is unavailable for this selection',canPublish:false});
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
const months=[['previous','2026-09-01','2026-09-30'],['current','2026-10-01','2026-10-31']];
export const CASH_INSIGHT_CURRENT_VERSION_SQL='SELECT s.snapshot_id,h.version_id FROM finance_history_v2.seals s LEFT JOIN finance_history_v2.version_heads h ON h.store_id=s.store_id AND h.date_from=s.date_from AND h.date_to=s.date_to WHERE s.store_id=$1 AND s.date_from=$2::date AND s.date_to=$3::date LIMIT 2';
export const CASH_INSIGHT_ROW_SQL="SELECT snapshot_id,store_id,date_from::text date_from,date_to::text date_to,kind,financial_version,sales_revision,cost_revision,body,body_hash,observed_at,invalidated FROM finance_review_supplement_v1.snapshots WHERE store_id=$1 AND date_from=$2::date AND date_to=$3::date AND kind='cash' AND financial_version=$4 LIMIT 2";
export function createCashInsightReportingService(db,supabase,{rejectedDiagnosticEnabled=false,model=null,enabled=false,preparedReporting=false,expiresAt=null,now=()=>new Date(),readFinancial=preparedReporting?readPreparedFinancialMonthInTransaction:readHistoryInTransaction}={}){
 const contexts=new WeakMap();
 const service={async read(scope,authorization,options={possibleCauseIds:[]}){
  const active=()=>{const clock=now();return typeof expiresAt==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(expiresAt)&&Number.isFinite(Date.parse(expiresAt))&&new Date(expiresAt).toISOString().slice(0,19)===expiresAt.slice(0,19)&&clock instanceof Date&&Number.isFinite(+clock)&&+clock<Date.parse(expiresAt);};
  if(enabled!==true||!active())return unavailable();
  if(!exact(scope,['storeId','currency','from','to'])||scope.storeId!==identity.storeId||scope.currency!=='GBP'||scope.from!=='2026-10-01'||scope.to!=='2026-10-31'||!exact(options,['possibleCauseIds'])||!Array.isArray(options.possibleCauseIds)||options.possibleCauseIds.length>2||options.possibleCauseIds.some(id=>typeof id!=='string'||!['stock','debtors','providerSettlements','supplierCredit','other'].includes(id))||new Set(options.possibleCauseIds).size!==options.possibleCauseIds.length)return unavailable();
  // Own bounded request data across authentication/transaction awaits.
  [scope,options]=structuredClone([scope,options]);
  const user=await reviewerAuthenticator(supabase,authorization)();if(!active())return unavailable();
  return db.transaction(async tx=>{
   await tx.exec('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
   await tx.query("SELECT set_config('night_scout.profit_user_id',$1,true)",[user.id]);
   const member=await tx.query('SELECT store_id FROM public.store_memberships WHERE store_id=$1 AND user_id=$2',[scope.storeId,user.id]);
   if(member.rows.length!==1)throw Error('Cash commentary store membership required');
   try{
    const clock=now();if(!(clock instanceof Date)||!Number.isFinite(+clock))return unavailable();
    const input={};
    for(const [key,from,to]of months){
     const boundScope={storeId:scope.storeId,currency:'GBP',from,to},versions=(await tx.query(CASH_INSIGHT_CURRENT_VERSION_SQL,[scope.storeId,from,to])).rows;
     if(versions.length!==1)return unavailable();
     const versionId=versions[0].version_id??versions[0].snapshot_id;
     const financialReport=await readFinancial(tx,boundScope,{now:()=>clock,selection:{edition:'synthetic-history-v2-2026-11',versionId}});
     if(financialReport?.state!=='supported'||financialReport.versionId!==versionId)return unavailable();
     const rows=(await tx.query(CASH_INSIGHT_ROW_SQL,[scope.storeId,from,to,versionId])).rows;
     if(rows.length!==1||!uuid(rows[0].snapshot_id))return unavailable();const cashRecord=structuredClone(rows[0]);if(cashRecord.observed_at instanceof Date)cashRecord.observed_at=cashRecord.observed_at.toISOString();
     input[key]={cashRecord,financialReport};
    }
    // These expectations come only from the current, member-authorised server
    // snapshot, not the local fixture manifest and never request parameters.
    const manifest={contract:'reviewed-cash-insight-inputs-v1',storeId:scope.storeId,currency:'GBP',timezone:'Europe/London',amounts:'total',...Object.fromEntries(Object.entries(input).map(([k,p])=>[k,{from:p.cashRecord.date_from,to:p.cashRecord.date_to,cashBodyHash:p.cashRecord.body_hash,financialDigest:profitEvidenceDigest(p.financialReport)}]))};
    const pack=createCashInsightFactPackCompiler(manifest).prepare(input,{now:clock}),context=prepareCashInsightCommentary(pack,pack.binding);
    if(context.state!=='ready')return unavailable();
    const review=reviewCashInsightCommentary(context,{findingId:context.payload.allowedFindingId,possibleCauseIds:options.possibleCauseIds},pack.binding);
    if(review.state!=='requires-human-review')return unavailable();
    if(!active())return unavailable();
    const sources=Object.fromEntries(Object.entries(input).map(([key,pair])=>[key,{financialVersionId:pair.financialReport.versionId,cashSnapshotId:pair.cashRecord.snapshot_id}]));
    const result={state:'supported',sources,expiresAt,contract:'cash-insight-preview-v2',scope:{...scope,timezone:'Europe/London'},verification:'member-authorised-current-selected-read-snapshot',checkedAt:clock.toISOString(),availableCauseIds:context.payload.possibleCauseIds,selectedCauseIds:options.possibleCauseIds,commentary:{text:review.text,status:'requires-human-review',canPublish:false,author:'application-rendered'}};
    contexts.set(result,{facts:cashInsightFactPackPayload(pack,pack.binding),binding:pack.binding});return result;
   }catch{return unavailable();}
  });
 },async generate(scope,authorization,options={possibleCauseIds:[]}){
  if(!model||JSON.stringify(options)!==JSON.stringify({possibleCauseIds:['supplierCredit']}))return unavailable();
  const initial=await service.read(scope,authorization,options),context=contexts.get(initial);
  if(initial.state!=='supported'||!context)return unavailable();
  const generated=await model.generate(context.facts,initial.expiresAt);
  // Model transport is outside every database transaction. Reauthenticate and
  // check membership/current evidence again after transport, including failures.
  const fresh=await service.read(scope,authorization,options),latest=contexts.get(fresh);
  if(fresh.state!=='supported'||!latest||JSON.stringify(initial.sources)!==JSON.stringify(fresh.sources)||JSON.stringify(context.binding)!==JSON.stringify(latest.binding))return unavailable();
  if(rejectedDiagnosticEnabled===true&&generated.state==='rejected-diagnostic'&&['tail-digits','tail-currency','tail-quantity','tail-date-word','tail-date-context'].includes(generated.reason)&&typeof generated.paragraph==='string'&&generated.paragraph.length<=1800)return {...fresh,commentary:{text:generated.paragraph,status:'rejected-diagnostic-only',author:'application-opening-chatgpt-rejected-diagnostic',reason:generated.reason,canPublish:false}};
  if(generated.state!=='generated')return fresh;
  return {...fresh,commentary:{text:generated.paragraph,status:'private-unaccepted',canPublish:false,author:'application-opening-chatgpt-draft-private-unaccepted'}};
 }};return service;
}
