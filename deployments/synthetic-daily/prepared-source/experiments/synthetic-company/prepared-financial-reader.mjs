import {createPreparedHistoryCfoAnalysis} from './prepared-cfo-analysis.mjs';
import {createHistoryCfoAnalysis} from './history-cfo-analysis.mjs';
/** Default-off private prepared reader. Caller MUST establish membership and a
 * fresh repeatable-read, read-only transaction first, as for the canonical seam.
 * No source rows are reconstructed and no slow fallback occurs on a miss. */
import {validatePreparedFinancialMonth} from './prepared-financial-result.mjs';
import {createPreparedHistoryCfoBriefing} from './history-cfo-evidence.mjs';
import {profitEvidenceDigest as digest} from '../financial-v1/profit-evidence-reader.mjs';
import {HISTORY_EDITION,HISTORY_FORMULA,historySourceAsOf} from './history-context.mjs';
import {MONTHLY_COST_ALLOCATION_METHOD} from '../financial-v1/monthly-cost-allocation.mjs';
import {SYNTHETIC_PAYROLL_ALLOCATION_POLICY} from './history-range-reader.mjs';
import {validHistorySelection} from './history-versions.mjs';
import {validProfitScope} from '../financial-v1/profit-reporting-service.mjs';
const fail=()=>({state:'unavailable',reason:'Prepared history evidence is not ready for this selection',contract:'history-v2-proposal'});
const exact=(x,ks)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===[...ks].sort().join(',');
const ensure=x=>{if(!x)throw Error('Prepared authority unavailable');};
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(x);
export const PREPARED_MONTH_READ_SQL=`SELECT p.body,p.body_hash,p.prepared_at,p.source_generation::text prepared_generation,
 g.generation::text current_generation,ps.body set_body,ps.set_hash,
 c.profile,c.edition,c.date_from::text anchor,c.through_day::text through,c.currency contract_currency,c.timezone contract_timezone,
 st.currency_code,st.timezone store_timezone,
 s.snapshot_id base_version,s.coverage_id,s.sales_revision base_sales_revision,s.cost_revision base_cost_revision,s.source_manifest base_manifest,
 cv.source_hash coverage_hash,cv.source_manifest coverage_manifest,
 h.version_id head_version,h.selection_id head_selection,
 v.sales_revision corrected_sales_revision,v.cost_revision corrected_cost_revision,v.source_manifest corrected_manifest,v.manifest_hash corrected_manifest_hash,v.parent_version_id,
 cs.selection_id selected_selection,cs.previous_version_id selected_previous,cs.version_id selected_version,
 EXISTS(SELECT 1 FROM finance_history_v2.invalidations i WHERE i.snapshot_id=s.snapshot_id) base_invalidated,
 EXISTS(SELECT 1 FROM finance_history_v2.correction_selections later WHERE later.store_id=p.store_id AND later.previous_version_id=p.financial_version) superseded
 FROM finance_history_v2.prepared_months p
 JOIN finance_history_v2.source_generations g ON g.store_id=p.store_id AND g.generation=p.source_generation
 JOIN finance_history_v2.prepared_sets ps ON ps.store_id=p.store_id AND ps.source_generation=p.source_generation
 JOIN finance_history_v2.contracts c ON c.store_id=p.store_id
 JOIN public.stores st ON st.id=p.store_id
 JOIN finance_history_v2.seals s ON s.store_id=p.store_id AND s.date_from=p.date_from AND s.date_to=p.date_to
 JOIN finance_history_v2.coverage cv ON cv.coverage_id=s.coverage_id AND cv.store_id=p.store_id AND cv.date_from=p.date_from AND cv.date_to=p.date_to AND cv.kind='month'
 LEFT JOIN finance_history_v2.version_heads h ON h.store_id=p.store_id AND h.date_from=p.date_from AND h.date_to=p.date_to
 LEFT JOIN finance_history_v2.correction_versions v ON v.version_id=h.version_id AND v.store_id=p.store_id AND v.date_from=p.date_from AND v.date_to=p.date_to
 LEFT JOIN finance_history_v2.correction_selections cs ON cs.selection_id=h.selection_id AND cs.version_id=h.version_id AND cs.store_id=p.store_id AND cs.date_from=p.date_from AND cs.date_to=p.date_to
 WHERE p.store_id=$1 AND p.currency=$2 AND p.edition=$3 AND p.date_from=$4::date AND p.date_to=$5::date
 AND p.financial_version=$6 AND p.formula_version=$7 AND p.allocation_version=$8 LIMIT 2`;
function checkedSet(row,scope,selection){
 const b=row.set_body;
 ensure(exact(b,['contract','storeId','currency','edition','sourceGeneration','months'])&&b.contract==='prepared-history-financial-set-v1'&&b.storeId===scope.storeId&&b.currency===scope.currency&&b.edition===HISTORY_EDITION&&b.sourceGeneration===row.current_generation&&digest(b)===row.set_hash);
 ensure(Array.isArray(b.months)&&b.months.length>0&&b.months.length<=120);
 const seen=new Set();let previous='';
 for(const m of b.months){
  ensure(exact(m,['from','to','versionId','bodyHash'])&&validProfitScope({...scope,from:m.from,to:m.to})&&uuid(m.versionId)&&/^[a-f0-9]{64}$/.test(m.bodyHash)&&m.from>previous&&!seen.has(m.from));seen.add(m.from);previous=m.from;
 }
 const entries=b.months.filter(m=>m.from===scope.from&&m.to===scope.to&&m.versionId===selection.versionId&&m.bodyHash===row.body_hash);ensure(entries.length===1);
}
export async function readPreparedFinancialMonthInTransaction(tx,scope,{selection,now=()=>new Date(),capturePreparedSources}={}){
 try{
  if(!validProfitScope(scope)||!validHistorySelection(selection)||scope.currency!=='GBP')return fail();
  const clock=now();ensure(clock instanceof Date&&Number.isFinite(+clock));
  const rows=(await tx.query(PREPARED_MONTH_READ_SQL,[scope.storeId,scope.currency,HISTORY_EDITION,scope.from,scope.to,selection.versionId,HISTORY_FORMULA,MONTHLY_COST_ALLOCATION_METHOD])).rows;
  ensure(rows.length===1);const row=rows[0];
  ensure(row.current_generation===row.prepared_generation&&typeof row.current_generation==='string'&&/^[1-9]\d*$/.test(row.current_generation));
  ensure(row.profile==='uk-gifts-v2'&&row.edition===HISTORY_EDITION&&row.anchor<=scope.from&&row.through>=scope.to&&row.contract_currency===scope.currency&&row.currency_code===scope.currency&&row.contract_timezone==='Europe/London'&&row.store_timezone==='Europe/London'&&!row.superseded);
  const coverage=row.coverage_manifest;ensure(coverage&&digest(coverage)===row.coverage_hash&&digest(row.base_manifest)===row.coverage_hash&&coverage.profile===row.profile&&coverage.scope?.storeId===scope.storeId&&coverage.scope?.currency===scope.currency&&coverage.scope?.from===scope.from&&coverage.scope?.to===scope.to);
  let salesRevision=row.base_sales_revision,costRevision=row.base_cost_revision,manifest=row.base_manifest;
  if(row.head_version){
   ensure(row.head_version===selection.versionId&&row.head_selection===row.selected_selection&&row.selected_version===selection.versionId&&row.parent_version_id===row.selected_previous&&row.corrected_manifest&&digest(row.corrected_manifest)===row.corrected_manifest_hash);
   salesRevision=row.corrected_sales_revision;costRevision=row.corrected_cost_revision;manifest=row.corrected_manifest;
  }else ensure(row.base_version===selection.versionId&&row.base_invalidated===false);
  ensure(manifest.edition===HISTORY_EDITION&&manifest.anchor===row.anchor&&manifest.formulaVersion===HISTORY_FORMULA&&manifest.sourceBasis==='synthetic-local'&&manifest.timezone==='Europe/London'&&manifest.sourceAsOf===historySourceAsOf(scope.to)&&manifest.salesRevision===salesRevision&&manifest.costRevision===costRevision);
  checkedSet(row,scope,selection);
  const record={...row.body,bodyHash:row.body_hash};
  ensure(validatePreparedFinancialMonth(record,{scope,financialVersionId:selection.versionId,salesRevision,costRevision,sourceGeneration:row.current_generation,edition:HISTORY_EDITION,formulaVersion:HISTORY_FORMULA,allocationMethod:MONTHLY_COST_ALLOCATION_METHOD,classificationPolicy:SYNTHETIC_PAYROLL_ALLOCATION_POLICY},{now:clock}));
  ensure(record.monthly.metadata.anchor===row.anchor&&record.monthly.metadata.observedAt===manifest.observedAt);
  if(typeof capturePreparedSources==='function')capturePreparedSources(structuredClone(record));
  const result=structuredClone(record.monthly);return {...result,cfoBriefing:createPreparedHistoryCfoBriefing(record,{now:clock})};
 }catch{return fail();}
}

/** Current/prior comparison from separately accepted prepared monthly records.
 * Source generation, access and current selections are checked in this same
 * transaction; no canonical order/event reconstruction is performed. */
export async function readPreparedHistoryAnalysisInTransaction(tx,scope,{selection,now=()=>new Date()}={}){
 const clock=now(),fixedNow=()=>clock;let currentRecord=null,priorRecord=null,current=null,prior=null;
 const currentResult=await readPreparedFinancialMonthInTransaction(tx,scope,{selection,now:fixedNow,capturePreparedSources:r=>{currentRecord=r;}});
 if(currentResult.state==='supported'){
  current=currentResult;
  const first=new Date(scope.from+'T00:00:00Z'),previous={...scope,from:new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()-1,1)).toISOString().slice(0,10),to:new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth(),0)).toISOString().slice(0,10)};
  try{
   const rows=(await tx.query('SELECT s.snapshot_id,h.version_id FROM finance_history_v2.seals s LEFT JOIN finance_history_v2.version_heads h USING(store_id,date_from,date_to) WHERE s.store_id=$1 AND s.date_from=$2 AND s.date_to=$3',[scope.storeId,previous.from,previous.to])).rows;
   if(rows.length===1){const result=await readPreparedFinancialMonthInTransaction(tx,previous,{selection:{edition:HISTORY_EDITION,versionId:rows[0].version_id||rows[0].snapshot_id},now:fixedNow,capturePreparedSources:r=>{priorRecord=r;}});if(result.state==='supported')prior=result;else priorRecord=null;}
  }catch{priorRecord=null;}
 }
 const binding=r=>r?{financialVersionId:r.versionId,salesRevision:r.salesRevision,costRevision:r.costRevision,observedAt:r.metadata.observedAt,from:r.scope.from,to:r.scope.to}:null;
 const analysis=currentRecord&&current?createPreparedHistoryCfoAnalysis(currentRecord,{prior:priorRecord,now:clock}):null;
 return {contract:'history-cfo-analysis-response-v1',scope:{...scope,timezone:'Europe/London'},sourceBasis:'synthetic-local',current:binding(current),prior:binding(prior),analysis:analysis??createHistoryCfoAnalysis({current:null,prior:null,now:clock,access:'denied',freshness:'invalidated'})};
}
