import test from 'node:test';
import assert from 'node:assert/strict';
import {compilePreparedFinancialMonth,validatePreparedFinancialMonth} from './prepared-financial-result.mjs';
import {profitBridge} from '../financial-v1/calculations.mjs';
import {profitEvidenceDigest as digest} from '../financial-v1/profit-evidence-reader.mjs';
import {HISTORY_EDITION,HISTORY_FORMULA,historySourceAsOf} from './history-context.mjs';
import {MONTHLY_COST_ALLOCATION_METHOD} from '../financial-v1/monthly-cost-allocation.mjs';
import {SYNTHETIC_PAYROLL_ALLOCATION_POLICY,validatedHistoryDaily} from './history-range-reader.mjs';
import {createHistoryRehearsal,importHistory} from './history-rehearsal.mjs';
import {readHistoryInTransaction} from './history-reader.mjs';
import {prepareHistoryRangeEvidence} from './prepared-range-evidence.mjs';
import {preparePreparedHistoryCfoAnalysis,unavailablePreparedHistoryCfoAnalysis} from './prepared-cfo-analysis.mjs';
const now=new Date('2026-11-29T12:00:00.000Z');
const clone=x=>JSON.parse(JSON.stringify(x));
const id='00000000-0000-4000-8000-000000000001',store='d7500000-0000-4000-8000-000000000009';
function fictional(){
 const scope={storeId:store,currency:'GBP',from:'2024-02-01',to:'2024-02-29'};
 const daily=Array.from({length:29},(_,i)=>{
  const sales={grossProductSales:1100,discounts:100,originalOrders:1,netProductSales:1000,netShipping:50,productRefundExVat:0,productRefundVat:0,shippingRefundExVat:0,shippingRefundVat:0,cashRefunded:0};
  const components={cogs:20,variableCosts:10,advertising:3,overheadIncludingDA:100+(i===28?1:0),depreciationAmortisation:5};
  return {date:'2024-02-'+String(i+1).padStart(2,'0'),versionId:id,sales,components,profit:profitBridge({...sales,...components})};
 });
 const sums=kind=>Object.fromEntries(Object.keys(daily[0][kind]).map(k=>[k,daily.reduce((s,r)=>s+r[kind][k],0)]));
 const sales={...sums('sales'),aov:{value:1000,reason:null},discountRate:{value:100/1100,reason:null},hasActivity:true,hasRefundActivity:false};
 const components=sums('components'),profit=profitBridge({...sales,...components});
 const monthly={state:'supported',contract:'history-v2-proposal',scope,versionId:id,snapshotId:id,metadata:{edition:HISTORY_EDITION,versionId:id,anchor:'2024-01-01',sourceAsOf:historySourceAsOf(scope.to),observedAt:'2026-11-01T12:00:00.000Z',formulaVersion:HISTORY_FORMULA,sourceBasis:'synthetic-local',verification:'canonical-source-revision-only'},sales,components,profit,report:{sales,components,profit},salesRevision:'a'.repeat(64),costRevision:'b'.repeat(64),cfoBriefing:{text:'Do not freeze this wording'}};
 const accounts={bank:0,processor:0,inventory:0,supplier_payable:0,accrued_payable:0,vat_control:0,net_payable:0,payroll_liability:0};
 const rangeEvidence={contract:'prepared-history-range-witness-v1',scope,versionId:id,payrollTotals:{salary:0,employer:0,pension:0},daily:daily.map(r=>({date:r.date,datedOverheadIncludingDA:r.components.overheadIncludingDA,hasActivity:true,hasRefundActivity:false,accounts:{...accounts}}))};
 return {monthly,daily,rangeEvidence,analysisEvidence:unavailablePreparedHistoryCfoAnalysis(),sourceGeneration:'42',preparedAt:now.toISOString()};
}
const compile=x=>compilePreparedFinancialMonth(x,{now});
const expected=r=>Object.fromEntries(['scope','financialVersionId','salesRevision','costRevision','sourceGeneration','edition','formulaVersion','allocationMethod','classificationPolicy'].map(k=>[k,r[k]]));
function reseal(r){const {bodyHash,...body}=r;return {...body,bodyHash:digest(body)};}
test('compiler retains exact monetary/count facts, complete leap-month daily records and source bindings',()=>{
 const input=fictional(),r=compile(input);
 assert.equal(validatePreparedFinancialMonth(r,expected(r),{now}),true);
 assert.equal(r.daily.length,29);assert.equal(r.daily.at(-1).date,'2024-02-29');
 assert.equal(r.monthly.components.overheadIncludingDA,2901);
 const {cfoBriefing,...facts}=input.monthly;assert.deepEqual(r.monthly,facts);
 assert.deepEqual(r.daily,input.daily);assert.equal(r.sourceGeneration,'42');
 assert.equal(r.edition,HISTORY_EDITION);assert.equal(r.allocationMethod,MONTHLY_COST_ALLOCATION_METHOD);assert.equal(r.classificationPolicy,SYNTHETIC_PAYROLL_ALLOCATION_POLICY);
 assert.doesNotMatch(JSON.stringify(r),/Do not freeze|postings|costEvents|Authorization/);
 assert.equal(Object.isFrozen(r.daily[0].sales),true);
 input.monthly.sales.netProductSales=0;assert.equal(r.monthly.sales.netProductSales,29000);
 assert.deepEqual(compile(fictional()),r,'Preparation is deterministic for identical fixed inputs');
});
test('validator refuses every changed current source/formula/allocation/company binding',()=>{
 const r=compile(fictional()),e=expected(r);
 for(const [k,v]of Object.entries({financialVersionId:'00000000-0000-4000-8000-000000000099',salesRevision:'c'.repeat(64),costRevision:'d'.repeat(64),sourceGeneration:'43',edition:'wrong',formulaVersion:'wrong',allocationMethod:'wrong',classificationPolicy:'wrong'}))assert.equal(validatePreparedFinancialMonth(r,{...e,[k]:v},{now}),false,k);
 assert.equal(validatePreparedFinancialMonth(r,{...e,scope:{...e.scope,storeId:'00000000-0000-4000-8000-000000000099'}},{now}),false);
 assert.equal(validatePreparedFinancialMonth(r,{...e,scope:{...e.scope,currency:'USD'}},{now}),false);
 assert.equal(validatePreparedFinancialMonth(r,{...e,extra:true},{now}),false);
 assert.equal(validatePreparedFinancialMonth(r,{...e,sourceGeneration:42},{now}),false);
});
test('compiler rejects stale/incomplete/open/month-mismatched inputs rather than filling zeros',()=>{
 for(const change of [x=>x.monthly.state='unavailable',x=>x.monthly.profit.state='incomplete',x=>x.monthly.scope.from='2024-02-02',x=>x.monthly.scope.to='2024-02-28',x=>x.monthly.metadata.formulaVersion='old',x=>x.monthly.metadata.edition='old',x=>x.monthly.snapshotId='00000000-0000-4000-8000-000000000099',x=>x.monthly.metadata.versionId='00000000-0000-4000-8000-000000000099',x=>x.monthly.metadata.anchor='2024-03-01']){
  const x=fictional();change(x);assert.throws(()=>compile(x));
 }
 const future=fictional();future.monthly.scope.from='2026-11-01';future.monthly.scope.to='2026-11-30';assert.throws(()=>compile(future));
});
test('daily missing/duplicate/reordered/wrong-version rows and nonconserving amounts are rejected',()=>{
 for(const change of [x=>x.daily.pop(),x=>x.daily[1]=clone(x.daily[0]),x=>x.daily.reverse(),x=>x.daily[0].versionId='00000000-0000-4000-8000-000000000099',x=>x.daily[0].sales.originalOrders=null,x=>x.daily[0].components.cogs+=1,x=>x.daily[0].profit.ebitda+=1,x=>x.daily[0].sales.netProductSales=0.5]){
  const x=fictional();change(x);assert.throws(()=>compile(x));
 }
});
test('a changed stored body is rejected even after an attacker recomputes its digest',()=>{
 const r=compile(fictional()),e=expected(r);
 const tampered=clone(r);tampered.daily[0].sales.netProductSales+=1;
 assert.equal(validatePreparedFinancialMonth(tampered,e,{now}),false);
 assert.equal(validatePreparedFinancialMonth(reseal(tampered),e,{now}),false);
 const monthly=clone(r);monthly.monthly.profit.ebitda+=1;assert.equal(validatePreparedFinancialMonth(reseal(monthly),e,{now}),false);
 const extra=clone(r);extra.extra='untrusted';assert.equal(validatePreparedFinancialMonth(extra,e,{now}),false);
});
test('timestamps and generations have exact bounded representation and closed horizons',()=>{
 for(const change of [x=>x.sourceGeneration='0',x=>x.sourceGeneration='042',x=>x.sourceGeneration='-1',x=>x.sourceGeneration='9223372036854775808',x=>x.sourceGeneration=42,x=>x.preparedAt='2026-11-30T12:00:00.000Z',x=>x.preparedAt='2024-02-01T00:00:00.000Z',x=>x.preparedAt='2026-11-29',x=>x.monthly.metadata.observedAt='2026-12-01T12:00:00.000Z',x=>x.monthly.metadata.observedAt='2024-02-01T12:00:00.000Z']){
  const x=fictional();change(x);assert.throws(()=>compile(x));
 }
 for(const g of ['1','9223372036854775807']){const x=fictional();x.sourceGeneration=g;assert.equal(compile(x).sourceGeneration,g);}
});
test('bounded plain JSON rejects accessors, hidden data, cycles and unsafe amounts',()=>{
 let accessed=false;const x=fictional();Object.defineProperty(x.daily[0].sales,'netProductSales',{enumerable:true,get(){accessed=true;return 1;}});assert.throws(()=>compile(x));assert.equal(accessed,false);
 for(const change of [x=>x.daily[0].sales.originalOrders=Infinity,x=>x.daily[0].sales.originalOrders=Number.MAX_SAFE_INTEGER+1,x=>x.monthly.extra=x,x=>x.monthly.extra='x'.repeat(1024*1024),x=>Object.defineProperty(x.monthly,'hidden',{value:'secret'}),x=>x.daily[0].sales=Object.create({netProductSales:1})]){const y=fictional();change(y);assert.throws(()=>compile(y));}
});
test('negative daily profit/refunds and zero denominators retain canonical behavior',()=>{
 const x=fictional();
 for(const row of x.daily){row.sales={grossProductSales:0,discounts:0,originalOrders:0,netProductSales:-100,netShipping:0,productRefundExVat:100,productRefundVat:20,shippingRefundExVat:0,shippingRefundVat:0,cashRefunded:120};row.profit=profitBridge({...row.sales,...row.components});}
 const sumSales=Object.fromEntries(Object.keys(x.daily[0].sales).map(k=>[k,x.daily.reduce((s,r)=>s+r.sales[k],0)]));
 x.monthly.sales={...sumSales,aov:{value:null,reason:'Non-positive denominator policy unresolved'},discountRate:{value:null,reason:'Non-positive denominator policy unresolved'},hasActivity:true,hasRefundActivity:true};x.monthly.profit=profitBridge({...x.monthly.sales,...x.monthly.components});x.monthly.report={sales:x.monthly.sales,components:x.monthly.components,profit:x.monthly.profit};
 const r=compile(x);assert.ok(r.monthly.profit.ebitda<0);assert.equal(r.monthly.profit.contributionMargin.value,null);assert.equal(r.daily[0].sales.originalOrders,0);assert.equal(r.daily[0].sales.netProductSales,-100);
});
test('actual generated canonical month and validated daily output compile without an alternate financial engine',{timeout:180000},async()=>{
 const h=await createHistoryRehearsal({withLoadedJanuary:false,now:()=>now});
 try{
  await importHistory(h,{from:'2026-01-01',asOf:'2026-02-02'});
  const seal=(await h.db.query("SELECT snapshot_id FROM finance_history_v2.seals WHERE store_id=$1 AND date_from='2026-01-01'",[h.storeId])).rows[0];
  assert.ok(seal,'Actual generator provides a January seal');
  const scope={storeId:h.storeId,currency:'GBP',from:'2026-01-01',to:'2026-01-31'};let daily,rangeEvidence,witness;
  const monthly=await h.db.transaction(async tx=>readHistoryInTransaction(tx,scope,{now:()=>now,selection:{edition:HISTORY_EDITION,versionId:seal.snapshot_id},captureValidatedSources:({report})=>{witness=report;daily=validatedHistoryDaily(report,scope,seal.snapshot_id);rangeEvidence=prepareHistoryRangeEvidence(report,scope,seal.snapshot_id,daily);}}));
  assert.equal(monthly.state,'supported');assert.equal(daily.length,31);
  const r=compile({monthly,daily,rangeEvidence,analysisEvidence:preparePreparedHistoryCfoAnalysis({current:{report:witness,scope,financialVersionId:seal.snapshot_id,observedAt:monthly.metadata.observedAt},sourceGeneration:'1',now}),sourceGeneration:'1',preparedAt:now.toISOString()});
  assert.equal(validatePreparedFinancialMonth(r,expected(r),{now}),true);
  const {cfoBriefing,...facts}=monthly;assert.deepEqual(r.monthly,facts);assert.deepEqual(r.daily,daily);
  for(const k of ['ebitda','operatingProfit','grossProfit','contribution'])assert.equal(r.daily.reduce((s,d)=>s+d.profit[k],0),monthly.profit[k]);
 }finally{await h.db.close();}
});
