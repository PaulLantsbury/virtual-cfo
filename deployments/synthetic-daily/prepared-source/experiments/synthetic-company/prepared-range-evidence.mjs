/** Private compact range witness, prepared only after canonical source validation.
 * No authentication, source freshness or database publication authority here. */
import {profitBridge} from '../financial-v1/calculations.mjs';
import {profitEvidenceDigest as digest} from '../financial-v1/profit-evidence-reader.mjs';
import {allocateMonthlyRecurringCost,MONTHLY_COST_ALLOCATION_METHOD} from '../financial-v1/monthly-cost-allocation.mjs';
import {SYNTHETIC_PAYROLL_ALLOCATION_POLICY,validatedHistoryDaily} from './history-range-reader.mjs';
const recurring=['salary','employer','pension'];
const variable=new Set(['storage','returns','pickPack','carrier','packaging','processor']);
const accounts=['bank','processor','inventory','supplier_payable','accrued_payable','vat_control','net_payable','payroll_liability'];
const capital={stock:['inventory'],debtors:[],providerSettlements:['processor'],supplierCredit:['supplier_payable','accrued_payable'],other:['vat_control','net_payable','payroll_liability']};
const bankKinds=new Set(['processor_payout','refund','processor_fee','supplier_payment','payroll_payment','payroll_remittance','vat_settlement']);
const salesKeys=['grossProductSales','discounts','originalOrders','netProductSales','netShipping','productRefundExVat','productRefundVat','shippingRefundExVat','shippingRefundVat','cashRefunded'];
const componentKeys=['cogs','variableCosts','advertising','overheadIncludingDA','depreciationAmortisation'];
const ensure=(v,m)=>{if(!v)throw Error(m);};
const sum=xs=>{ensure(xs.every(Number.isSafeInteger),'Unsafe prepared range amount');const n=Number(xs.reduce((n,v)=>n+BigInt(v),0n));ensure(Number.isSafeInteger(n),'Prepared range overflow');return n;};
const equal=(a,b)=>digest(a)===digest(b);
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===[...keys].sort().join(',');
const days=(from,to)=>{const a=[];for(let t=Date.parse(from);t<=Date.parse(to);t+=86400000)a.push(new Date(t).toISOString().slice(0,10));return a;};

export function prepareHistoryRangeEvidence(witness,full,versionId,daily=validatedHistoryDaily(witness,full,versionId)){
 const payrollTotals=Object.fromEntries(recurring.map(k=>[k,0]));
 const journal=witness.salesManifest?.sourceEvents?.filter(r=>r.event_date>=full.from&&r.event_date<=full.to&&r.body?.kind!=='opening');
 ensure(Array.isArray(journal),'Canonical dated journal required');
 const ids=new Set();
 for(const row of journal){ensure(!ids.has(row.source_id)&&digest(row.body)===row.row_hash&&row.body.date===row.event_date&&Array.isArray(row.body.postings),'Prepared journal scope/hash');ids.add(row.source_id);ensure(sum(row.body.postings.map(p=>p.amount))===0,'Unbalanced prepared journal');const bank=sum(row.body.postings.filter(p=>p.account==='bank').map(p=>p.amount));ensure(bank===0||bankKinds.has(row.body.kind),'Unsupported bank movement');}
 for(const row of witness.costEvents)for(const p of row.body.postings)if(recurring.includes(p.account.slice(8))&&p.account.startsWith('expense:'))payrollTotals[p.account.slice(8)]=sum([payrollTotals[p.account.slice(8)],p.amount]);
 const result={contract:'prepared-history-range-witness-v1',scope:{...full},versionId,payrollTotals,daily:days(full.from,full.to).map(date=>{
  const selected=journal.filter(r=>r.event_date===date);
  const datedOverheadIncludingDA=sum(witness.costEvents.filter(r=>r.event_date===date).flatMap(r=>r.body.postings.filter(p=>p.account.startsWith('expense:')&&!variable.has(p.account.slice(8))&&p.account!=='expense:marketing').map(p=>p.amount)));
  const hasRefundActivity=witness.selectedRefunds.some(r=>r.event_date===date);
  return {date,datedOverheadIncludingDA,hasRefundActivity,hasActivity:hasRefundActivity||witness.selectedOrders.some(r=>r.event_date===date),accounts:Object.fromEntries(accounts.map(a=>[a,sum(selected.flatMap(r=>r.body.postings.filter(p=>p.account===a).map(p=>p.amount)))]))};
 })};
 ensure(validatePreparedRangeEvidence(result,full,versionId),'Prepared range witness invalid');
 ensure(equal(daily.map(r=>r.date),result.daily.map(r=>r.date)),'Prepared daily dates differ');
 return result;
}

export function validatePreparedRangeEvidence(e,scope,versionId){
 try{
  ensure(exact(e,['contract','scope','versionId','payrollTotals','daily'])&&e.contract==='prepared-history-range-witness-v1'&&equal(e.scope,scope)&&e.versionId===versionId,'Prepared range binding');
  ensure(exact(e.payrollTotals,recurring)&&Object.values(e.payrollTotals).every(Number.isSafeInteger),'Prepared payroll');
  const expected=days(scope.from,scope.to);ensure(expected.length>=28&&expected.length<=31&&e.daily?.length===expected.length,'Prepared range dates');
  for(let i=0;i<expected.length;i++){const r=e.daily[i];ensure(exact(r,['date','datedOverheadIncludingDA','hasActivity','hasRefundActivity','accounts'])&&r.date===expected[i]&&Number.isSafeInteger(r.datedOverheadIncludingDA)&&typeof r.hasActivity==='boolean'&&typeof r.hasRefundActivity==='boolean'&&(!r.hasRefundActivity||r.hasActivity)&&exact(r.accounts,accounts)&&Object.values(r.accounts).every(Number.isSafeInteger),'Prepared dated row');}
  return true;
 }catch{return false;}
}

/** Trusted reader must validate the complete parent record and current authority. */
export function readPreparedHistoryRangePart(record,part){
 const full=record.scope,e=record.rangeEvidence,versionId=record.financialVersionId;
 ensure(validatePreparedRangeEvidence(e,full,versionId)&&part.storeId===full.storeId&&part.currency===full.currency&&part.from>=full.from&&part.to<=full.to&&part.from<=part.to,'Prepared range selection');
 const financial=record.daily.filter(r=>r.date>=part.from&&r.date<=part.to),dated=e.daily.filter(r=>r.date>=part.from&&r.date<=part.to);
 ensure(financial.length===days(part.from,part.to).length&&dated.length===financial.length,'Prepared partial coverage');
 const sales={...record.monthly.sales,...Object.fromEntries(salesKeys.map(k=>[k,sum(financial.map(r=>r.sales[k]))])),hasActivity:dated.some(r=>r.hasActivity),hasRefundActivity:dated.some(r=>r.hasRefundActivity)};
 const components=Object.fromEntries(componentKeys.map(k=>[k,sum(financial.map(r=>r.components[k]))]));
 const datedOverhead=sum(dated.map(r=>r.datedOverheadIncludingDA)),portions=[];
 for(const costId of recurring){const a=allocateMonthlyRecurringCost({storeId:full.storeId,currency:full.currency,costId,from:part.from,to:part.to,sources:[{storeId:full.storeId,currency:full.currency,costId,month:full.from.slice(0,7),sourceVersionId:versionId,selection:'selected',amountPence:e.payrollTotals[costId],coverage:{complete:true,from:full.from,to:full.to},classification:{type:'recurring-monthly',approved:true,approvalId:SYNTHETIC_PAYROLL_ALLOCATION_POLICY}}]});ensure(a.state==='supported','Prepared allocation unavailable');portions.push(...a.portions.map(p=>({...p,costId,methodVersion:a.methodVersion})));}
 const before=e.daily.filter(r=>r.date<part.from),through=e.daily.filter(r=>r.date<=part.to);
 const amount=(rows,a)=>sum(rows.map(r=>r.accounts[a]));
 const workingCapital=Object.fromEntries(Object.entries(capital).map(([k,aa])=>[k,-sum(aa.map(a=>amount(dated,a)))]));
 const datedAccrualEbitda=profitBridge({...sales,...components,overheadIncludingDA:datedOverhead}).ebitda,allocatedEbitda=profitBridge({...sales,...components}).ebitda;
 const bound={from:part.from,to:part.to,monthFrom:full.from,monthTo:full.to,versionId,salesRevision:record.salesRevision,costRevision:record.costRevision,policy:'synthetic-cash-journal-v1'};
 let cashDatedPortion={state:'unavailable',...bound,reason:'Independent dated cash sources could not be reconciled'};
 const selectedBankMovementPence=amount(dated,'bank');
 if(sum([datedAccrualEbitda,...Object.values(workingCapital)])===selectedBankMovementPence){const c={state:'supported',...bound,openingBankOffsetPence:amount(before,'bank'),closingBankOffsetPence:amount(through,'bank'),selectedBankMovementPence,fullMonthBankMovementPence:amount(e.daily,'bank'),closingProviderOffsetPence:amount(through,'processor'),fullMonthProviderMovementPence:amount(e.daily,'processor'),workingCapital,datedAccrualEbitda,allocatedEbitda,allocatedToDatedEbitdaAdjustment:sum([datedAccrualEbitda,-allocatedEbitda])};cashDatedPortion={...c,proofHash:digest(c)};}
 return {sales,components,datedOverhead,portions,cashDatedPortion,allocationMethod:MONTHLY_COST_ALLOCATION_METHOD};
}
