/** Review-only projection: display preferences are never evidence authority. */
export type PrivateCashScope={storeId:string;currency:'GBP';from:string;to:string};
export const cashCauseLabels:Record<string,string>={supplierCredit:'Bills and other costs recorded as owed',providerSettlements:'Money waiting for payment providers to pay out',stock:'Stock balances',debtors:'Money owed by customers',other:'Tax, payroll and other operating balances'};
/** Only pass a key from accepted page sources, never a requested selector label.
 * This invalidates old reads; it does not assert equality with server versions.
 * The returned draft remains separately reviewed, never normal-page advice. */
export type PrivateCashReadContext={enabled?:boolean;sourceReady?:boolean;evidenceKey?:string|null};
type CashReadAuthority={status:string;userId:string|null;storeId:string|null;revision:number};
export function privateCashReadSelection(auth:CashReadAuthority,scope:PrivateCashScope|null,selected:string[],context:PrivateCashReadContext={}){
 if(context.enabled!==true||context.sourceReady!==true||typeof context.evidenceKey!=='string'||!context.evidenceKey.trim()||context.evidenceKey.length>8192||auth.status!=='ready'||!auth.userId||!Number.isSafeInteger(auth.revision)||!scope||auth.storeId!==scope.storeId||scope.storeId!=='d7500000-0000-4000-8000-000000000009'||scope.currency!=='GBP'||scope.from!=='2026-10-01'||scope.to!=='2026-10-31'||!Array.isArray(selected)||selected.length>2||new Set(selected).size!==selected.length||selected.some(id=>!Object.hasOwn(cashCauseLabels,id)))return null;
 return {userId:auth.userId,authorityRevision:auth.revision,evidenceKey:context.evidenceKey,scope:{storeId:scope.storeId,currency:scope.currency,from:scope.from,to:scope.to},ids:[...selected].sort()};
}
export function privateCashMonth(storeId:string,month:string):PrivateCashScope|null{
 if(!storeId||!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))return null;
 const [year,m]=month.split('-').map(Number);if(year<2000||year>2100)return null;
 return {storeId,currency:'GBP',from:month+'-01',to:new Date(Date.UTC(year,m,0)).toISOString().slice(0,10)};
}
export type PrivateCashPreview={contract:'cash-insight-preview-v1';state:'supported';scope:PrivateCashScope&{timezone:'Europe/London'};verification:'member-authorised-current-selected-read-snapshot';availableCauseIds:string[];selectedCauseIds:string[];commentary:{text:string;status:'requires-human-review';canPublish:false;author:'application-rendered'};checkedAt:string};
/** Never relabel a retained response for a changed company/month/selection. */
const exact=(value:any,keys:string[])=>!!value&&typeof value==='object'&&!Array.isArray(value)&&Object.getPrototypeOf(value)===Object.prototype&&Object.keys(value).sort().join(',')===[...keys].sort().join(',');
export function privateCashPreview(raw:any,scope:PrivateCashScope,selected:string[],now=Date.now()):PrivateCashPreview|null{
 if(!exact(raw,['state','contract','scope','verification','checkedAt','availableCauseIds','selectedCauseIds','commentary'])||!exact(raw.scope,['storeId','currency','from','to','timezone'])||!exact(raw.commentary,['text','status','canPublish','author'])||raw.verification!=='member-authorised-current-selected-read-snapshot'||raw.scope.timezone!=='Europe/London'||raw.contract!=='cash-insight-preview-v1'||raw.state!=='supported'||!raw.scope||Object.keys(scope).some(k=>raw.scope[k]!==scope[k as keyof PrivateCashScope]))return null;
 const a=raw.availableCauseIds,s=raw.selectedCauseIds,c=raw.commentary;
 if(!Array.isArray(a)||new Set(a).size!==a.length||!a.every((x:any)=>typeof x==='string'&&Object.hasOwn(cashCauseLabels,x))||!Array.isArray(s)||s.length>2||new Set(s).size!==s.length||!s.every((x:any)=>a.includes(x))||JSON.stringify([...s].sort())!==JSON.stringify([...selected].sort()))return null;
 if(!c||c.status!=='requires-human-review'||c.canPublish!==false||c.author!=='application-rendered'||typeof c.text!=='string'||!c.text.trim()||c.text.length>4000||typeof raw.checkedAt!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(raw.checkedAt)||!Number.isFinite(Date.parse(raw.checkedAt))||Date.parse(raw.checkedAt)>now)return null;
 return {contract:raw.contract,state:raw.state,scope:{...scope,timezone:'Europe/London'},verification:raw.verification,availableCauseIds:[...a],selectedCauseIds:[...s],commentary:{text:c.text,status:c.status,canPublish:false,author:c.author},checkedAt:raw.checkedAt};
}
