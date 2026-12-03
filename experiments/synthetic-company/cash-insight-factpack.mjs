/** Pure OFFLINE compiler. Reviewed manifest is trusted configuration, NOT data
 * supplied by a claimant. No network, files, credentials or publication. */
import {supplementalDigest} from './supplemental-reader.mjs';
import {profitEvidenceDigest} from '../financial-v1/profit-evidence-reader.mjs';
import {cashSupplementView} from '../../artifacts/virtual-cfo/src/lib/cashSupplement.ts';
import {historySourceAsOf} from './history-context.mjs';
import {RESERVED_SYNTHETIC_IDENTITY as identity} from './staging-payload.mjs';
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
const brands=new WeakSet(),hash=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v),integer=Number.isSafeInteger;
const sum=xs=>{if(!xs.every(integer))throw Error('invalid');const n=xs.reduce((a,b)=>a+BigInt(b),0n);if(n>BigInt(Number.MAX_SAFE_INTEGER)||n<BigInt(Number.MIN_SAFE_INTEGER))throw Error('invalid');return Number(n);};
const freeze=v=>{if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v);}return v;};
const completeMonth=(from,to)=>{if(!/^\d{4}-\d{2}-01$/.test(from)||!/^\d{4}-\d{2}-\d{2}$/.test(to))return false;const next=new Date(from+'T00:00:00Z');if(!Number.isFinite(+next)||next.toISOString().slice(0,10)!==from)return false;next.setUTCMonth(next.getUTCMonth()+1);return new Date(+next-86400000).toISOString().slice(0,10)===to;};
const wcNames={stock:'Inventory control-account movement',debtors:'Customer receivable control-account movement',providerSettlements:'Provider settlement control-account movement',supplierCredit:'Supplier and accrued-payable control-account movement',other:'Other operating control-account movements'};
const hypotheses={
 stock:{possibleExplanation:'Inventory buying, goods sold or other recorded stock movements could be relevant to the inventory balance change.',unknowns:['The aggregate does not identify purchasing decisions, quantities, slow stock or payment terms.'],checks:['Check the dated inventory records and their matched supplier entries.']},
 debtors:{possibleExplanation:'Timing of customer invoices, receipts or recorded adjustments could be relevant to the receivable balance change.',unknowns:['The aggregate does not establish overdue customers, collectability or why an amount is unpaid.'],checks:['Check the dated receivable entries and matched receipts before drawing a collection conclusion.']},
 providerSettlements:{possibleExplanation:'Timing of provider payouts or other recorded processor movements could be relevant to funds outside the bank.',unknowns:['The aggregate does not establish a failed payout, reserve, hold or provider fault.'],checks:['Check the dated processor entries and corresponding bank payouts.']},
 supplierCredit:{possibleExplanation:'Recorded supplier or accrued-balance entries and payments could be relevant to this combined payable movement.',unknowns:['Supplier credit includes accrued payables; the aggregate does not establish late payment, changed terms or a discretionary payment decision.'],checks:['Separate supplier from accrued-payable entries and match the dated settlements before considering any explanation.']},
 other:{possibleExplanation:'Timing of VAT or payroll-related control-account entries and settlements could be relevant to this model category.',unknowns:['The combined category does not establish which individual balance or transaction explains the movement.'],checks:['Inspect the VAT, net-payable and payroll-liability roll-forwards separately.']}
};
/** The caller must pin this manifest itself in its reviewed private package.
 * Candidate data cannot supply alternative pins through prepare(). */
export function createCashInsightFactPackCompiler(reviewedManifest){
 const manifest=structuredClone(reviewedManifest);
 if(manifest?.contract!=='reviewed-cash-insight-inputs-v1'||manifest.storeId!==identity.storeId||manifest.currency!=='GBP'||manifest.timezone!=='Europe/London'||manifest.amounts!=='total'||!['previous','current'].every(k=>{const p=manifest[k];return p&&completeMonth(p.from,p.to)&&hash(p.cashBodyHash)&&hash(p.financialDigest);}))throw Error('Reviewed private manifest required');
 if(new Date(Date.parse(manifest.previous.to+'T00:00:00Z')+86400000).toISOString().slice(0,10)!==manifest.current.from)throw Error('Contiguous complete comparison months required');
 freeze(manifest);const manifestHash=profitEvidenceDigest(manifest);
 return Object.freeze({manifestHash,prepare(input,{now=new Date()}={}){
  const withheld=reason=>freeze({state:'withheld',reason,canPublish:false,payload:null,binding:null});
  try{
   if(!Number.isFinite(+now))return withheld('invalid-clock');
   if(!input||Object.keys(input).sort().join(',')!=='current,previous')return withheld('input-shape');
   const periods={};
   for(const kind of ['previous','current']){
    const pin=manifest[kind],pair=input[kind],row=pair?.cashRecord,f=pair?.financialReport,b=row?.body;
    if(!pair||Object.keys(pair).sort().join(',')!=='cashRecord,financialReport')return withheld('input-shape');
    if(!row||row.invalidated!==false||row.kind!=='cash'||row.store_id!==manifest.storeId||row.date_from!==pin.from||row.date_to!==pin.to||row.body_hash!==pin.cashBodyHash||supplementalDigest(b)!==pin.cashBodyHash||profitEvidenceDigest(f)!==pin.financialDigest)return withheld('reviewed-input-mismatch');
    if(!uuid(f?.versionId)||!hash(f?.salesRevision)||!hash(f?.costRevision)||f?.state!=='supported'||f.contract!=='history-v2-proposal'||f.snapshotId!==f.versionId||f.scope?.storeId!==manifest.storeId||f.scope.currency!=='GBP'||f.scope.from!==pin.from||f.scope.to!==pin.to||f.metadata?.edition!=='synthetic-history-v2-2026-11'||f.metadata.sourceBasis!=='synthetic-local'||f.metadata.verification!=='canonical-source-revision-only'||f.metadata.versionId!==f.versionId||f.metadata.formulaVersion!=='night-scout-v11-2026-10-30'||f.metadata.sourceAsOf!==historySourceAsOf(pin.to)||!Number.isFinite(Date.parse(f.metadata.observedAt))||Date.parse(f.metadata.observedAt)>+now||Date.parse(f.metadata.observedAt)<Date.parse(historySourceAsOf(pin.to)))return withheld('financial-scope-mismatch');
    if(row.financial_version!==f.versionId||row.sales_revision!==f.salesRevision||row.cost_revision!==f.costRevision||b?.contract!=='reviewed-supplement-v1'||b.kind!=='cash'||b.sourceBasis!=='synthetic-local'||b.financialVersionId!==f.versionId||b.salesRevision!==f.salesRevision||b.costRevision!==f.costRevision||b.scope?.storeId!==manifest.storeId||b.scope.currency!=='GBP'||b.scope.timezone!=='Europe/London'||b.scope.from!==pin.from||b.scope.to!==pin.to||row.observed_at!==b.observedAt||!Number.isFinite(Date.parse(b.observedAt))||Date.parse(b.observedAt)>+now)return withheld('financial-source-mismatch');
    const view=cashSupplementView(b.payload,f,now),da=f.components?.depreciationAmortisation;
    if(!view||view.evidence.observedAt!==b.observedAt||!integer(da)||da<0||Object.keys(view.evidence.workingCapital).sort().join(',')!=='debtors,other,providerSettlements,stock,supplierCredit'||Object.keys(view.evidence.bankMovements).sort().join(',')!=='financing,investing,other,taxAndInterest')return withheld('incomplete-reconciliation');
    const e=view.evidence,opening=view.cash.openingBankCash,closing=view.cash.closingBankCash,operatingProfit=sum([e.ebitda,-da]);
    if(sum([f.profit.contribution,-f.components.overheadIncludingDA])!==operatingProfit)return withheld('profit-bridge-mismatch');
    periods[kind]={from:pin.from,to:pin.to,ebitda:e.ebitda,depreciationAmortisation:da,operatingProfit,workingCapital:structuredClone(e.workingCapital),operatingCash:e.operatingCash,openingBank:opening,closingBank:closing,bankMovements:structuredClone(e.bankMovements),unsettledProviderFunds:e.unsettledProviderFunds};
   }
   const p=periods.previous,c=periods.current;if(p.closingBank!==c.openingBank)return withheld('bank-rollforward-mismatch');
   const contrast=c.operatingCash===0?'zero-net-operating-cash':c.operatingProfit>0&&c.operatingCash<0?'operating-profit-with-operating-cash-use':c.operatingProfit<0&&c.operatingCash>0?'operating-loss-with-operating-cash-generation':'separate-profit-and-cash';
   const attributions=Object.entries(c.workingCapital).filter(([,n])=>n!==0).map(([component,amountPence])=>({component,label:wcNames[component],amountPence,basis:'reconciled-accounting-effect-not-root-cause'}));
   const possibleCauses=attributions.map(({component})=>({component,status:'possible-not-established',...structuredClone(hypotheses[component])}));
   // No identifiers or operational source hashes in the model-facing payload.
   const payload={contract:'cash-insight-factpack-v1',state:'private-unverified',sourceBasis:'local-reviewed-fictional-records',currency:'GBP',timezone:'Europe/London',moneyUnit:'integer-pence',amounts:'total',costTiming:'actual-complete-calendar-months',periods,findings:{contrast,comparison:{basis:'previous-complete-calendar-month-not-trend',operatingProfitChange:sum([c.operatingProfit,-p.operatingProfit]),operatingCashChange:sum([c.operatingCash,-p.operatingCash])},attributions},possibleCauses,limitations:['Accounting bridge components reconcile the measures; they do not establish a commercial root cause.','Possible explanations are conditional checks, not likely or proven causes.','Different month lengths are explicit; no daily-rate comparison or multi-period trend is inferred.','Bank balances are dated stocks, not current spending permission; pending provider funds are outside bank cash.','This local reviewed-fixture pack is not live membership or current-selected-version attestation.']};
   const binding={manifestHash,evidenceKey:profitEvidenceDigest({manifestHash,payload}),from:c.from,to:c.to,comparisonFrom:p.from,comparisonTo:p.to};
   const context=freeze({state:'prepared-only',canPublish:false,payload,binding});brands.add(context);return context;
  }catch{return withheld('invalid-or-incomplete-input');}
 }});
}
export function cashInsightFactPackPayload(context,expectedBinding){
 try{if(!context||!brands.has(context)||context.state!=='prepared-only'||profitEvidenceDigest(expectedBinding)!==profitEvidenceDigest(context.binding))return null;return context.payload;}catch{return null;}
}
