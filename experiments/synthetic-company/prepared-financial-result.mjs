/** Offline-only proposed prepared financial contract. No database, authentication,
 * publication, network or runtime-reader integration. The caller must supply the
 * canonical monthly response and validatedHistoryDaily output from one trusted
 * source snapshot. A valid digest is NOT source freshness or access authority. */
import {profitBridge} from '../financial-v1/calculations.mjs';
import {profitEvidenceDigest as digest} from '../financial-v1/profit-evidence-reader.mjs';
import {HISTORY_EDITION,HISTORY_FORMULA,historySourceAsOf,historyToday} from './history-context.mjs';
import {MONTHLY_COST_ALLOCATION_METHOD} from '../financial-v1/monthly-cost-allocation.mjs';
import {SYNTHETIC_PAYROLL_ALLOCATION_POLICY} from './history-range-reader.mjs';
import {prepareHistoryCfoEvidence,validatePreparedHistoryCfoEvidence} from './history-cfo-evidence.mjs';
import {validatePreparedRangeEvidence} from './prepared-range-evidence.mjs';
import {validatePreparedHistoryCfoAnalysisEvidence} from './prepared-cfo-analysis.mjs';

export const PREPARED_FINANCIAL_CONTRACT='prepared-history-financial-month-v1';
export const PREPARED_FINANCIAL_MAX_BYTES=1024*1024;
const DAY=86400000;
const SALES=['grossProductSales','discounts','originalOrders','netProductSales','netShipping','productRefundExVat','productRefundVat','shippingRefundExVat','shippingRefundVat','cashRefunded'];
const COMPONENTS=['cogs','variableCosts','advertising','overheadIncludingDA','depreciationAmortisation'];
const MONTH=['state','contract','versionId','snapshotId','metadata','scope','sales','components','profit','report','salesRevision','costRevision'];
const TOP=['contract','scope','financialVersionId','salesRevision','costRevision','sourceGeneration','edition','formulaVersion','allocationMethod','classificationPolicy','preparedAt','sourceAsOf','monthly','daily','cfoEvidence','rangeEvidence','analysisEvidence','bodyHash'];
const object=x=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.getPrototypeOf(x)===Object.prototype;
const exact=(x,keys)=>object(x)&&Object.keys(x).sort().join(',')===[...keys].sort().join(',');
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(x);
const revision=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const day=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&!x.startsWith('0000')&&Number.isFinite(Date.parse(x+'T12:00:00Z'))&&new Date(x+'T12:00:00Z').toISOString().slice(0,10)===x;
const utc=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
const generation=x=>typeof x==='string'&&/^[1-9]\d{0,18}$/.test(x)&&BigInt(x)<=9223372036854775807n;
const ensure=(x,message)=>{if(!x)throw Error(message);};
const same=(a,b)=>digest(a)===digest(b);
const safe=x=>{ensure(Number.isSafeInteger(x),'Prepared amounts/counts must be integer pence');return x;};
const sum=xs=>{const n=xs.reduce((a,b)=>a+BigInt(safe(b)),0n);ensure(n>=BigInt(Number.MIN_SAFE_INTEGER)&&n<=BigInt(Number.MAX_SAFE_INTEGER),'Prepared amount overflow');return Number(n);};
function jsonCopy(value){
 const seen=new Set();let nodes=0;
 function visit(x,depth){
  ensure(++nodes<=100000&&depth<=32,'Prepared JSON exceeds bound');
  if(x===null||typeof x==='string'||typeof x==='boolean')return;
  if(typeof x==='number'){ensure(Number.isFinite(x)&&(!Number.isInteger(x)||Number.isSafeInteger(x)),'Prepared JSON numeric precision');return;}
  ensure(x&&typeof x==='object'&&!seen.has(x),'Prepared JSON must be plain acyclic data');seen.add(x);
  ensure(Array.isArray(x)?Object.getPrototypeOf(x)===Array.prototype:object(x),'Prepared JSON prototype');
  const keys=Object.keys(x);ensure(Reflect.ownKeys(x).length===keys.length+(Array.isArray(x)?1:0),'Prepared JSON hidden property');
  if(Array.isArray(x))ensure(keys.length===x.length&&keys.every((k,i)=>k===String(i)),'Prepared JSON sparse array');
  for(const k of keys){const d=Object.getOwnPropertyDescriptor(x,k);ensure(d&&'value'in d&&!['__proto__','constructor','prototype'].includes(k),'Prepared JSON accessor/key');visit(d.value,depth+1);}seen.delete(x);
 }
 visit(value,0);const encoded=JSON.stringify(value);ensure(Buffer.byteLength(encoded)<=PREPARED_FINANCIAL_MAX_BYTES,'Prepared result exceeds size limit');return JSON.parse(encoded);
}
const freeze=x=>{if(x&&typeof x==='object'){for(const v of Object.values(x))freeze(v);Object.freeze(x);}return x;};
function checkedBody(record,now){
 ensure(exact(record,TOP),'Prepared contract keys');
 ensure(record.contract===PREPARED_FINANCIAL_CONTRACT&&record.edition===HISTORY_EDITION&&record.formulaVersion===HISTORY_FORMULA&&record.allocationMethod===MONTHLY_COST_ALLOCATION_METHOD&&record.classificationPolicy===SYNTHETIC_PAYROLL_ALLOCATION_POLICY,'Prepared calculation contract');
 const s=record.scope;
 ensure(exact(s,['storeId','currency','from','to'])&&uuid(s.storeId)&&s.currency==='GBP'&&day(s.from)&&day(s.to)&&s.from.endsWith('-01'),'Prepared month scope');
 const d=new Date(s.from+'T12:00:00Z');d.setUTCMonth(d.getUTCMonth()+1);d.setUTCDate(0);
 ensure(s.to===d.toISOString().slice(0,10),'Prepared complete month required');
 ensure(now instanceof Date&&Number.isFinite(+now)&&s.to<historyToday(now),'Prepared month must be closed');
 ensure(uuid(record.financialVersionId)&&revision(record.salesRevision)&&revision(record.costRevision)&&generation(record.sourceGeneration),'Prepared source binding');
 ensure(utc(record.preparedAt)&&Date.parse(record.preparedAt)<=+now&&record.sourceAsOf===historySourceAsOf(s.to)&&Date.parse(record.preparedAt)>=Date.parse(record.sourceAsOf),'Prepared time horizon');
 const m=record.monthly;
 ensure(exact(m,MONTH)&&m.state==='supported'&&m.contract==='history-v2-proposal'&&m.versionId===record.financialVersionId&&m.snapshotId===m.versionId&&same(m.scope,s)&&m.salesRevision===record.salesRevision&&m.costRevision===record.costRevision,'Prepared monthly binding');
 const meta=m.metadata;
 ensure(exact(meta,['edition','versionId','anchor','sourceAsOf','observedAt','formulaVersion','sourceBasis','verification'])&&meta.edition===record.edition&&meta.versionId===m.versionId&&meta.formulaVersion===record.formulaVersion&&meta.sourceAsOf===record.sourceAsOf&&meta.sourceBasis==='synthetic-local'&&meta.verification==='canonical-source-revision-only'&&day(meta.anchor)&&meta.anchor<=s.from&&utc(meta.observedAt)&&Date.parse(meta.observedAt)>=Date.parse(record.sourceAsOf)&&Date.parse(meta.observedAt)<=Date.parse(record.preparedAt),'Prepared canonical metadata');
 ensure(object(m.sales)&&exact(m.components,COMPONENTS)&&exact(m.report,['sales','components','profit'])&&same(m.report,{sales:m.sales,components:m.components,profit:m.profit}),'Prepared monthly facts');
 for(const k of SALES)safe(m.sales[k]);for(const k of COMPONENTS)safe(m.components[k]);
 ensure(same(m.profit,profitBridge({...m.sales,...m.components})),'Prepared monthly canonical profit differs');
 const rows=record.daily,n=(Date.parse(s.to)-Date.parse(s.from))/DAY+1;
 ensure(Array.isArray(rows)&&rows.length===n&&n<=31,'Prepared complete daily coverage');
 for(let i=0;i<n;i++){
  const r=rows[i],date=new Date(Date.parse(s.from)+i*DAY).toISOString().slice(0,10);
  ensure(exact(r,['date','versionId','sales','components','profit'])&&r.date===date&&r.versionId===m.versionId&&exact(r.sales,SALES)&&exact(r.components,COMPONENTS),'Prepared daily scope/order');
  for(const k of SALES)safe(r.sales[k]);for(const k of COMPONENTS)safe(r.components[k]);
  ensure(same(r.profit,profitBridge({...r.sales,...r.components})),'Prepared daily canonical profit differs');
 }
 for(const k of SALES)ensure(sum(rows.map(r=>r.sales[k]))===m.sales[k],'Prepared daily sales do not conserve month');
 for(const k of COMPONENTS)ensure(sum(rows.map(r=>r.components[k]))===m.components[k],'Prepared daily costs do not conserve month');
 ensure(validatePreparedHistoryCfoEvidence(record.cfoEvidence,m),'Prepared CFO fact proof differs');
 ensure(validatePreparedRangeEvidence(record.rangeEvidence,s,m.versionId),'Prepared range proof differs');
 ensure(validatePreparedHistoryCfoAnalysisEvidence(record.analysisEvidence,m,record.sourceGeneration),'Prepared analysis proof differs');
 const {bodyHash,...body}=record;ensure(revision(bodyHash)&&bodyHash===digest(body),'Prepared body hash');
 return record;
}
/** Pure compiler. It does not establish generation authority or publish a result.
 * CFO wording is deliberately not copied: only the canonical financial facts are
 * retained, so a later reader must regenerate time-sensitive briefing/status. */
export function compilePreparedFinancialMonth({monthly,daily,rangeEvidence,analysisEvidence,sourceGeneration,preparedAt},{now=new Date()}={}){
 const input=jsonCopy({monthly,daily,rangeEvidence,analysisEvidence,sourceGeneration,preparedAt});
 ensure(object(input.monthly),'Canonical monthly response required');
 const m=Object.fromEntries(MONTH.map(k=>[k,input.monthly[k]]));
 const body={contract:PREPARED_FINANCIAL_CONTRACT,scope:m.scope,financialVersionId:m.versionId,salesRevision:m.salesRevision,costRevision:m.costRevision,sourceGeneration:input.sourceGeneration,edition:HISTORY_EDITION,formulaVersion:HISTORY_FORMULA,allocationMethod:MONTHLY_COST_ALLOCATION_METHOD,classificationPolicy:SYNTHETIC_PAYROLL_ALLOCATION_POLICY,preparedAt:input.preparedAt,sourceAsOf:m.metadata?.sourceAsOf,monthly:m,daily:input.daily,cfoEvidence:prepareHistoryCfoEvidence(input.monthly),rangeEvidence:input.rangeEvidence,analysisEvidence:input.analysisEvidence};
 const record=jsonCopy({...body,bodyHash:digest(body)});checkedBody(record,now);return freeze(record);
}
/** Shape/integrity and exact expected binding only. A future authorised reader
 * must obtain expected values from current server-side authority in the same
 * transaction; browser-provided expected values confer no trust. */
export function validatePreparedFinancialMonth(record,expected,{now=new Date()}={}){
 try{
  const r=checkedBody(jsonCopy(record),now);
  ensure(exact(expected,['scope','financialVersionId','salesRevision','costRevision','sourceGeneration','edition','formulaVersion','allocationMethod','classificationPolicy']),'Exact prepared expectation required');
  ensure(same(r.scope,expected.scope)&&['financialVersionId','salesRevision','costRevision','sourceGeneration','edition','formulaVersion','allocationMethod','classificationPolicy'].every(k=>r[k]===expected[k]),'Prepared current-source expectation differs');return true;
 }catch{return false;}
}
