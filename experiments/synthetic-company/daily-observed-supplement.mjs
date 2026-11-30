/** Offline, observed-day synthetic sidecar. Never a closed-month financial report.
 * No network, SQL, credentials, scheduling or financial publication. */
import {generate,addDays,date,PROFILE} from './generator.mjs';
import {buildAcquisitionSource,ACQUISITION_POLICY} from './acquisition-source.mjs';
import {RESERVED_SYNTHETIC_IDENTITY as identity} from './staging-payload.mjs';
import {historyToday,HISTORY_EDITION} from './history-context.mjs';
import {profitEvidenceDigest as digest} from '../financial-v1/profit-evidence-reader.mjs';
export const DAILY_OBSERVED_CONTRACT='synthetic-daily-observed-supplement-v1';
export const DAILY_OBSERVED_FROM='2026-11-01';
export const DAILY_OBSERVED_CEILING='2026-12-19';
const ensure=(ok,m)=>{if(!ok)throw Error(m);};
const plain=x=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.getPrototypeOf(x)===Object.prototype;
const exact=(x,keys)=>plain(x)&&Object.keys(x).sort().join(',')===keys.split(',').sort().join(',');
const sum=xs=>{ensure(xs.every(Number.isSafeInteger),'Integer pence/counts required');const n=Number(xs.reduce((a,b)=>a+BigInt(b),0n));ensure(Number.isSafeInteger(n),'Observed integer overflow');return n;};
const unsigned=x=>Number.isSafeInteger(x)&&x>=0&&!Object.is(x,-0);
const signed=x=>Number.isSafeInteger(x)&&!Object.is(x,-0);
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const utc=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
const normalized=e=>{const v=structuredClone(e);delete v.refs.openingCohort;return v;};
const operatingKinds=new Set(['processor_payout','refund','processor_fee','supplier_payment','payroll_payment','payroll_remittance','vat_settlement']);
const countKeys=['originalOrders','identifiedFirstOrders','identifiedRepeatOrders','guestOrders','unknownOrders','paidFirstCustomers'];
const spendKeys=['advertising','acquisition','retention','unallocated'];
const revenueKeys=['netProductSales','identifiedFirst','identifiedRepeat','guest','unknown'];
const sessionKeys=['sessions','cartSessions','checkoutSessions','purchasingSessions','orders'];
function freeze(x){if(x&&typeof x==='object'){for(const v of Object.values(x))freeze(v);Object.freeze(x);}return x;}
function validPin(pin){return exact(pin,'storeId,edition,sourceGeneration,throughDay')&&pin.storeId===identity.storeId&&pin.edition===HISTORY_EDITION&&typeof pin.sourceGeneration==='string'&&/^[1-9]\d{0,15}$/.test(pin.sourceGeneration)&&pin.throughDay>=DAILY_OBSERVED_FROM&&pin.throughDay<=DAILY_OBSERVED_CEILING&&/^\d{4}-\d{2}-\d{2}$/.test(pin.throughDay);}
function dayValid(row){
 if(!exact(row,'date,sourceEventCount,sourceEventHash,cash,customers,spend,revenue,analytics,identityWitnesses')||!unsigned(row.sourceEventCount)||!hash(row.sourceEventHash))return false;
 const c=row.cash;
 if(!exact(c,'openingBankPence,closingBankPence,operatingCashPence,bankMovementPence,unsettledProviderFundsPence,bankLedgerHash')||!Object.entries(c).every(([k,v])=>k==='bankLedgerHash'?hash(v):signed(v))||c.unsettledProviderFundsPence<0||sum([c.openingBankPence,c.bankMovementPence])!==c.closingBankPence||c.operatingCashPence!==c.bankMovementPence)return false;
 if(!exact(row.customers,countKeys.join(','))||!Object.values(row.customers).every(unsigned)||sum(countKeys.slice(1,5).map(k=>row.customers[k]))!==row.customers.originalOrders||row.customers.paidFirstCustomers>row.customers.identifiedFirstOrders)return false;
 if(!exact(row.spend,spendKeys.join(','))||!Object.values(row.spend).every(unsigned)||sum(spendKeys.slice(1).map(k=>row.spend[k]))!==row.spend.advertising)return false;
 if(!exact(row.revenue,revenueKeys.join(','))||!Object.values(row.revenue).every(signed)||sum(revenueKeys.slice(1).map(k=>row.revenue[k]))!==row.revenue.netProductSales)return false;
 if(!exact(row.analytics,sessionKeys.join(','))||!Object.values(row.analytics).every(unsigned)||row.analytics.orders!==row.customers.originalOrders||row.analytics.sessions<row.analytics.cartSessions||row.analytics.cartSessions<row.analytics.checkoutSessions||row.analytics.checkoutSessions<row.analytics.purchasingSessions||row.analytics.purchasingSessions>row.analytics.orders)return false;
 if(!Array.isArray(row.identityWitnesses)||row.identityWitnesses.length!==row.customers.identifiedFirstOrders+row.customers.identifiedRepeatOrders||row.identityWitnesses.some(w=>!exact(w,'customerId,firstOrder')||!/^synthetic-customer:[a-f0-9]{24}$/.test(w.customerId)||typeof w.firstOrder!=='boolean'))return false;
 if(row.identityWitnesses.filter(w=>w.firstOrder).length!==row.customers.identifiedFirstOrders)return false;
 return true;
}
/** Strict structural validator. The installer must additionally compare source
 * commitments to the authorised immutable financial history, in one snapshot. */
export function validateDailyObservedSupplement(body,pin,{now=new Date()}={}){
 try{
  if(!(now instanceof Date)||!Number.isFinite(+now))return false;
  if(!validPin(pin)||!exact(body,'contract,scope,source,observedAt,coverage,days,limitations')||body.contract!==DAILY_OBSERVED_CONTRACT||!exact(body.scope,'storeId,currency,timezone,from,to')||body.scope.storeId!==pin.storeId||body.scope.currency!=='GBP'||body.scope.timezone!=='Europe/London'||body.scope.from!==DAILY_OBSERVED_FROM||body.scope.to!==pin.throughDay||!utc(body.observedAt)||Date.parse(body.observedAt)>+now||body.scope.to>=historyToday(new Date(body.observedAt)))return false;
  if(!exact(body.source,'edition,sourceGeneration,throughDay,profile,anchor,policy,sourceEventManifestHash,openingBankPence')||body.source.edition!==pin.edition||body.source.sourceGeneration!==pin.sourceGeneration||body.source.throughDay!==pin.throughDay||body.source.profile!==PROFILE.version||body.source.anchor!=='2024-11-01'||body.source.policy!==ACQUISITION_POLICY||!hash(body.source.sourceEventManifestHash)||!signed(body.source.openingBankPence))return false;
  if(!exact(body.coverage,'financialCosts,customerEconomics,cohortMaturity,cashBasis,analyticsBasis')||body.coverage.financialCosts!=='not-asserted'||body.coverage.customerEconomics!=='not-asserted'||body.coverage.cohortMaturity!=='not-asserted'||body.coverage.cashBasis!=='actual-dated-synthetic-journal'||body.coverage.analyticsBasis!=='simulated-session-events')return false;
  if(!Array.isArray(body.days)||body.days.length<1||body.days.length>49||!Array.isArray(body.limitations)||body.limitations.length!==4||!body.limitations.every(x=>typeof x==='string'&&x.length<=400))return false;
  for(let i=0;i<body.days.length;i++){const row=body.days[i];if(row.date!==addDays(body.scope.from,i)||!dayValid(row)||row.cash.openingBankPence!==(i?body.days[i-1].cash.closingBankPence:body.source.openingBankPence))return false;}
  if(body.days.at(-1).date!==body.scope.to||digest(body.days.map(r=>({date:r.date,eventCount:r.sourceEventCount,eventHash:r.sourceEventHash})))!==body.source.sourceEventManifestHash)return false;
  return true;
 }catch{return false;}
}
/** Reconstructs the full anchored journal before selecting current observed days.
 * The pin describes expected live state, not evidence that this code read it. */
export function prepareDailyObservedSupplement({pin,observedAt},{now=new Date()}={}){
 ensure(validPin(pin),'Exact finite synthetic financial source pin required');date(pin.throughDay);ensure(now instanceof Date&&Number.isFinite(+now)&&utc(observedAt)&&Date.parse(observedAt)<=+now&&pin.throughDay<historyToday(new Date(observedAt)),'Only completed observed London days are eligible');
 const fixture=generate({from:'2024-11-01',asOf:addDays(pin.throughDay,1)}),source=buildAcquisitionSource(generate({from:'2024-01-01',asOf:addDays(pin.throughDay,1)}));
 const eventsByDay=new Map();for(const e of fixture.events){ensure(sum(e.postings.map(p=>p.amount))===0,'Balanced source journal required');if(!eventsByDay.has(e.date))eventsByDay.set(e.date,[]);eventsByDay.get(e.date).push(e);}
 const byOrder=new Map(source.orderObservations.map(o=>[o.orderId,o])),ordersByDay=new Map(),refundsByDay=new Map(),spendByDay=new Map();
 for(const [rows,map] of [[source.orderObservations,ordersByDay],[source.refundObservations,refundsByDay],[source.spendAllocations,spendByDay]])for(const r of rows){if(!map.has(r.date))map.set(r.date,[]);map.get(r.date).push(r);}
 const analyticsByDay=new Map(source.analyticsDays.map(d=>[d.date,d]));let bank=0,processor=0,openingBankPence=null;const days=[],sourceDays=[];
 for(let day=fixture.from;day<=fixture.to;day=addDays(day,1)){
  const events=eventsByDay.get(day)||[],opening=bank,ledger=[];
  for(const e of events){const movement=sum(e.postings.filter(p=>p.account==='bank').map(p=>p.amount));bank=sum([bank,movement]);processor=sum([processor,...e.postings.filter(p=>p.account==='processor').map(p=>p.amount)]);if(movement&&e.kind!=='opening'){ensure(operatingKinds.has(e.kind),'Unclassified bank movement');ledger.push({id:e.id,date:day,amount:movement,hash:digest(normalized(e))});}}
  if(day<DAILY_OBSERVED_FROM)continue;if(openingBankPence===null)openingBankPence=opening;
  const orders=ordersByDay.get(day)||[],allocations=spendByDay.get(day)||[],refunds=refundsByDay.get(day)||[],a=analyticsByDay.get(day);ensure(a,'Daily simulated session coverage required');
  const first=o=>o.identityState==='identified'&&o.firstOrderId===o.orderId;
  const customers={originalOrders:orders.length,identifiedFirstOrders:orders.filter(first).length,identifiedRepeatOrders:orders.filter(o=>o.identityState==='identified'&&!first(o)).length,guestOrders:orders.filter(o=>o.identityState==='guest').length,unknownOrders:orders.filter(o=>o.identityState==='unknown').length,paidFirstCustomers:orders.filter(o=>o.paidFirst).length};
  const segment=o=>!o||o.identityState==='unknown'?'unknown':o.identityState==='guest'?'guest':first(o)?'identifiedFirst':'identifiedRepeat';
  const revenue={netProductSales:0,identifiedFirst:0,identifiedRepeat:0,guest:0,unknown:0};for(const o of orders)revenue[segment(o)]=sum([revenue[segment(o)],o.netProductSales]);for(const r of refunds)revenue[segment(byOrder.get(r.orderId))]=sum([revenue[segment(byOrder.get(r.orderId))],-r.netProductRefund]);revenue.netProductSales=sum(revenueKeys.slice(1).map(k=>revenue[k]));
  const sourcePairs=events.map(e=>[e.id,digest(normalized(e))]).sort(([a],[b])=>a.localeCompare(b));
  sourceDays.push({date:day,eventPairs:sourcePairs});
  days.push({date:day,sourceEventCount:events.length,sourceEventHash:digest(sourcePairs),cash:{openingBankPence:opening,closingBankPence:bank,operatingCashPence:sum(ledger.map(r=>r.amount)),bankMovementPence:sum(ledger.map(r=>r.amount)),unsettledProviderFundsPence:processor,bankLedgerHash:digest(ledger)},customers,spend:Object.fromEntries(spendKeys.map(k=>[k,sum(allocations.map(a=>a[k]))])),revenue,analytics:Object.fromEntries(sessionKeys.map(k=>[k,a[k]])),identityWitnesses:orders.filter(o=>o.identityState==='identified').map(o=>({customerId:o.customerId,firstOrder:first(o)}))});
 }
 const body={contract:DAILY_OBSERVED_CONTRACT,scope:{storeId:pin.storeId,currency:'GBP',timezone:'Europe/London',from:DAILY_OBSERVED_FROM,to:pin.throughDay},source:{edition:pin.edition,sourceGeneration:pin.sourceGeneration,throughDay:pin.throughDay,profile:PROFILE.version,anchor:'2024-11-01',policy:ACQUISITION_POLICY,sourceEventManifestHash:digest(days.map(r=>({date:r.date,eventCount:r.sourceEventCount,eventHash:r.sourceEventHash}))),openingBankPence},observedAt,coverage:{financialCosts:'not-asserted',customerEconomics:'not-asserted',cohortMaturity:'not-asserted',cashBasis:'actual-dated-synthetic-journal',analyticsBasis:'simulated-session-events'},days,limitations:['Observed fictional cash/customer activity only; no provider or bank-feed acceptance.','Costs, first-order contribution and mature payback are not established by this partial-period dataset.','Sessions and paid-first advertising allocation are declared synthetic observations, not platform attribution.','Only completed source days are included; this offline package is not authority to publish or extend a feed.']};
 ensure(validateDailyObservedSupplement(body,pin,{now}),'Compiled daily observed body failed validation');return freeze({state:'prepared-only',body,bodyHash:digest(body),sourceProof:{days:sourceDays}});
}
/** One bounded batch is sufficient. Distinct customers are deduplicated across
 * days; cash balances use endpoint stocks, never sums or payroll allocations. */
export function aggregateDailyObservedSupplement(body,pin,{from,to},{now=new Date()}={}){
 ensure(validateDailyObservedSupplement(body,pin,{now}),'Current validated observed source required');date(from);date(to);ensure(from>=body.scope.from&&to<=body.scope.to&&from<=to,'Covered observed range required');
 const rows=body.days.filter(r=>r.date>=from&&r.date<=to),sumFields=(parent,keys)=>Object.fromEntries(keys.map(k=>[k,sum(rows.map(r=>r[parent][k]))]));
 const ids=rows.flatMap(r=>r.identityWitnesses),customers={...sumFields('customers',countKeys),identifiedCustomers:new Set(ids.map(w=>w.customerId)).size,uniqueReturningCustomers:new Set(ids.filter(w=>!w.firstOrder).map(w=>w.customerId)).size};
 return freeze({contract:'synthetic-observed-range-v1',scope:{...body.scope,from,to},source:{...body.source},observedAt:body.observedAt,coverage:{...body.coverage},cash:{openingBankPence:rows[0].cash.openingBankPence,closingBankPence:rows.at(-1).cash.closingBankPence,operatingCashPence:sum(rows.map(r=>r.cash.operatingCashPence)),bankMovementPence:sum(rows.map(r=>r.cash.bankMovementPence)),unsettledProviderFundsPence:rows.at(-1).cash.unsettledProviderFundsPence},customers,spend:sumFields('spend',spendKeys),revenue:sumFields('revenue',revenueKeys),analytics:sumFields('analytics',sessionKeys),limitations:[...body.limitations]});
}
