import type {CashLexicalRejection} from '../../../../experiments/synthetic-company/cash-insight-model.mjs';
import type {ReviewedMonth} from './reviewedHistorySeries.ts';
import {reviewedSupplement} from './reviewedSupplement.ts';
import {cashFinancialContext,cashSupplementView} from './cashSupplement.ts';
import type {CashInsightSources} from '../../../../experiments/synthetic-company/cash-insight-reporting.mjs';
/** Review-only projection: display preferences are never evidence authority. */
export type PrivateCashScope={storeId:string;currency:'GBP';from:string;to:string};
export const cashCauseLabels:Record<string,string>={supplierCredit:'Bills and other costs recorded as owed',providerSettlements:'Money waiting for payment providers to pay out',stock:'Stock balances',debtors:'Money owed by customers',other:'Tax, payroll and other operating balances'};
const uuid=(value:unknown):value is string=>typeof value==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);
const exact=(value:unknown,keys:string[]):value is Record<string,unknown>=>!!value&&typeof value==='object'&&!Array.isArray(value)&&Object.getPrototypeOf(value)===Object.prototype&&Object.keys(value).sort().join(',')===[...keys].sort().join(',');
const sourceShape=(value:unknown):value is CashInsightSources=>exact(value,['current','previous'])&&[value.current,value.previous].every(s=>exact(s,['financialVersionId','cashSnapshotId'])&&uuid(s.financialVersionId)&&uuid(s.cashSnapshotId));
const sameSources=(a:CashInsightSources,b:CashInsightSources)=>a.current.financialVersionId===b.current.financialVersionId&&a.current.cashSnapshotId===b.current.cashSnapshotId&&a.previous.financialVersionId===b.previous.financialVersionId&&a.previous.cashSnapshotId===b.previous.cashSnapshotId;
declare const acceptedSources:unique symbol;
export type AcceptedPrivateCashSources=CashInsightSources&{readonly [acceptedSources]:true};
const accepted=new WeakSet<object>();
/** Reuse the normal monthly financial/supplement/cash validators. No selector,
 * opaque key, range digest or observed-range body can supply source authority.
 * The sourceReady caller gate must additionally reflect fetching/error/access
 * state; retained source objects alone cannot establish current readiness. */
export function privateCashSourceBinding(current:ReviewedMonth|null,currentCash:unknown,previous:ReviewedMonth|null,previousCash:unknown,now=new Date()):AcceptedPrivateCashSources|null{
 const pair=(month:ReviewedMonth|null,raw:unknown,from:string,to:string)=>{
  if(!month||month.input.access!=='allowed'||month.input.freshness!=='current'||month.selection.storeId!=='d7500000-0000-4000-8000-000000000009'||month.selection.currency!=='GBP'||month.selection.timezone!=='Europe/London'||month.selection.edition!=='synthetic-history-v2-2026-11'||month.selection.period.from!==from||month.selection.period.to!==to||!uuid(month.selection.versionId)||month.evidence.versionId!==month.selection.versionId||month.evidence.verification!=='canonical-source-revision-only')return null;
  const evidence=reviewedSupplement(raw,month,'cash',now);
  if(!evidence||!cashSupplementView(evidence.payload,cashFinancialContext(month),now))return null;
  return Object.freeze({financialVersionId:month.selection.versionId,cashSnapshotId:evidence.snapshotId as string});
 };
 try{
  const c=pair(current,currentCash,'2026-10-01','2026-10-31'),p=pair(previous,previousCash,'2026-09-01','2026-09-30');
  if(!c||!p)return null;
  const result=Object.freeze({current:c,previous:p}) as AcceptedPrivateCashSources;accepted.add(result);return result;
 }catch{return null;}
}
export type PrivateCashReadContext={enabled?:boolean;sourceReady?:boolean;expectedSources?:AcceptedPrivateCashSources|null};
type CashReadAuthority={status:string;userId:string|null;storeId:string|null;revision:number};
export function privateCashReadSelection(auth:CashReadAuthority,scope:PrivateCashScope|null,selected:string[],context:PrivateCashReadContext={}){
 const sources=context.expectedSources;
 if(context.enabled!==true||context.sourceReady!==true||!sources||!accepted.has(sources)||auth.status!=='ready'||!auth.userId||!Number.isSafeInteger(auth.revision)||!scope||auth.storeId!==scope.storeId||scope.storeId!=='d7500000-0000-4000-8000-000000000009'||scope.currency!=='GBP'||scope.from!=='2026-10-01'||scope.to!=='2026-10-31'||!Array.isArray(selected)||selected.length>2||new Set(selected).size!==selected.length||selected.some(id=>!Object.hasOwn(cashCauseLabels,id)))return null;
 return {userId:auth.userId,authorityRevision:auth.revision,expectedSources:sources,scope:{storeId:scope.storeId,currency:scope.currency,from:scope.from,to:scope.to},ids:[...selected].sort()};
}
export function privateCashMonth(storeId:string,month:string):PrivateCashScope|null{
 if(!storeId||!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))return null;
 const [year,m]=month.split('-').map(Number);if(year<2000||year>2100)return null;
 return {storeId,currency:'GBP',from:month+'-01',to:new Date(Date.UTC(year,m,0)).toISOString().slice(0,10)};
}
export type PrivateCashPreview={contract:'cash-insight-preview-v2';state:'supported';expiresAt:string;scope:PrivateCashScope&{timezone:'Europe/London'};sources:CashInsightSources;verification:'member-authorised-current-selected-read-snapshot';availableCauseIds:string[];selectedCauseIds:string[];commentary:({text:string;status:'requires-human-review';canPublish:false;author:'application-rendered'}|{text:string;status:'private-unaccepted';canPublish:false;author:'application-opening-chatgpt-draft-private-unaccepted'}|{text:string;status:'rejected-diagnostic-only';author:'application-opening-chatgpt-rejected-diagnostic';reason:CashLexicalRejection;canPublish:false});checkedAt:string};
const isLexicalReason=(v:unknown):v is CashLexicalRejection=>typeof v==='string'&&['tail-digits','tail-currency','tail-quantity','tail-date-word','tail-date-context'].includes(v);
/** Never display a paragraph read against another current OR prior source. */
export function privateCashPreview(raw:unknown,scope:PrivateCashScope,selected:string[],expectedSources:AcceptedPrivateCashSources|null,now=Date.now(),generated=false):PrivateCashPreview|null{
 if(!expectedSources||!accepted.has(expectedSources)||!exact(raw,['state','contract','scope','sources','expiresAt','verification','checkedAt','availableCauseIds','selectedCauseIds','commentary'])||!sourceShape(raw.sources)||!sameSources(raw.sources,expectedSources)||!exact(raw.scope,['storeId','currency','from','to','timezone'])||!(exact(raw.commentary,['text','status','canPublish','author'])||exact(raw.commentary,['text','status','canPublish','author','reason']))||raw.verification!=='member-authorised-current-selected-read-snapshot'||raw.scope.timezone!=='Europe/London'||raw.contract!=='cash-insight-preview-v2'||raw.state!=='supported'||raw.scope.storeId!==scope.storeId||raw.scope.currency!==scope.currency||raw.scope.from!==scope.from||raw.scope.to!==scope.to)return null;
 if(typeof raw.expiresAt!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(raw.expiresAt)||!Number.isFinite(Date.parse(raw.expiresAt))||new Date(raw.expiresAt).toISOString().slice(0,19)!==raw.expiresAt.slice(0,19)||Date.parse(raw.expiresAt)<=now)return null;
 const a=raw.availableCauseIds,s=raw.selectedCauseIds,c=raw.commentary;
 if(!Array.isArray(a)||new Set(a).size!==a.length||!a.every((x:unknown)=>typeof x==='string'&&Object.hasOwn(cashCauseLabels,x))||!Array.isArray(s)||s.length>2||new Set(s).size!==s.length||!s.every((x:unknown)=>a.includes(x))||JSON.stringify([...s].sort())!==JSON.stringify([...selected].sort()))return null;
 if(c.canPublish!==false||!(c.author==='application-rendered'&&c.status==='requires-human-review'&&!('reason'in c)||generated&&c.author==='application-opening-chatgpt-draft-private-unaccepted'&&c.status==='private-unaccepted'&&!('reason'in c)||generated&&c.author==='application-opening-chatgpt-rejected-diagnostic'&&c.status==='rejected-diagnostic-only'&&isLexicalReason(c.reason)&&typeof c.text==='string'&&c.text.length<=1800&&!/[\p{Cf}\p{Cs}\p{Cc}\p{Zl}\p{Zp}<>]|https?:|www\./iu.test(c.text))||typeof c.text!=='string'||!c.text.trim()||c.text.length>4000||typeof raw.checkedAt!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(raw.checkedAt)||!Number.isFinite(Date.parse(raw.checkedAt))||Date.parse(raw.checkedAt)>now)return null;
 let commentary:PrivateCashPreview['commentary'];
 if(c.author==='application-rendered')commentary={text:c.text,status:'requires-human-review',canPublish:false,author:'application-rendered'};
 else if(c.author==='application-opening-chatgpt-rejected-diagnostic'){if(!isLexicalReason(c.reason))return null;commentary={text:c.text,status:'rejected-diagnostic-only',canPublish:false,author:'application-opening-chatgpt-rejected-diagnostic',reason:c.reason};}
 else commentary={text:c.text,status:'private-unaccepted',canPublish:false,author:'application-opening-chatgpt-draft-private-unaccepted'};

 return {contract:raw.contract,state:raw.state,expiresAt:raw.expiresAt,scope:{...scope,timezone:'Europe/London'},sources:{current:{...raw.sources.current},previous:{...raw.sources.previous}},verification:raw.verification,availableCauseIds:[...a],selectedCauseIds:[...s],commentary,checkedAt:raw.checkedAt};
}
