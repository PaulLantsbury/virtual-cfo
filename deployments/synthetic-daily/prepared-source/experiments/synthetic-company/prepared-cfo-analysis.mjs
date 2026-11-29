/** Private prepared deterministic comparison. Uses the existing canonical engine
 * only during preparation; no new advice rules, raw-row storage or model calls. */
import {createHistoryCfoAnalysis} from './history-cfo-analysis.mjs';
import {POLICY_VERSION} from '../../lib/cfo-engine/index.mjs';
import {PROFIT_EVIDENCE_VERSION} from '../financial-v1/profit-evidence.mjs';
import {profitEvidenceDigest as digest} from '../financial-v1/profit-evidence-reader.mjs';
import {RESERVED_SYNTHETIC_IDENTITY as identity} from './staging-payload.mjs';
import {historyToday} from './history-context.mjs';
const CONTRACT='prepared-history-cfo-analysis-v1';
const keys=['netProductSales','netShipping','cogs','variableCosts','advertising','overheads','da','grossProfit','contributionBeforeMarketing','contribution','operatingProfit','ebitda'];
const exact=(x,ks)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===ks.split(',').sort().join(',');
const same=(a,b)=>digest(a)===digest(b);
const amount=(m,k)=>k==='netProductSales'||k==='netShipping'?m.sales[k]:k==='cogs'||k==='variableCosts'||k==='advertising'?m.components[k]:k==='overheads'?m.components.overheadIncludingDA:k==='da'?m.components.depreciationAmortisation:m.profit[k];
const binding=m=>({financialVersionId:m.versionId,salesRevision:m.salesRevision,costRevision:m.costRevision,observedAt:m.metadata.observedAt,from:m.scope.from,to:m.scope.to});
const witnessed=r=>({financialVersionId:r.financialVersionId,salesRevision:r.report.salesRevision,costRevision:r.report.costRevision,observedAt:r.observedAt,from:r.scope.from,to:r.scope.to});
const immediatelyPrior=(m,p)=>{const date=new Date(m.scope.from+'T00:00:00Z');return p.from===new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()-1,1)).toISOString().slice(0,10)&&p.to===new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),0)).toISOString().slice(0,10);};
export function unavailablePreparedHistoryCfoAnalysis(){return {contract:CONTRACT,status:'unavailable'};}
export function preparePreparedHistoryCfoAnalysis({current,prior=null,sourceGeneration,now=new Date()}){
 const currentOnly=createHistoryCfoAnalysis({current,now,access:'allowed',freshness:'current'});
 const withPrior=prior?createHistoryCfoAnalysis({current,prior,now,access:'allowed',freshness:'current'}):null;
 const result={contract:CONTRACT,status:'prepared',sourceGeneration,policyVersion:POLICY_VERSION.version,formulaVersion:PROFIT_EVIDENCE_VERSION,current:witnessed(current),prior:prior?witnessed(prior):null,currentOnly,withPrior};
 const monthly={scope:current.scope,versionId:current.financialVersionId,salesRevision:current.report.salesRevision,costRevision:current.report.costRevision,metadata:{observedAt:current.observedAt},sales:current.report.sales,components:current.report.components,profit:current.report.profit};
 return validatePreparedHistoryCfoAnalysisEvidence(result,monthly,sourceGeneration)?result:unavailablePreparedHistoryCfoAnalysis();
}
function outputValid(output,m,priorBinding){
 if(!exact(output,'schemaVersion,status,mode,scope,policyVersion,formulaVersion,headline,explanation,facts,bridge,sources,investigation,limitation,reason,canExecute')||output.schemaVersion!=='cfo-analysis-v1'||!['ready','withheld'].includes(output.status)||output.mode!=='reviewed'||output.policyVersion!==POLICY_VERSION.version||output.formulaVersion!==PROFIT_EVIDENCE_VERSION||output.canExecute!==false)return false;
 if(!exact(output.scope,'companyId,storeId,currency,timeZone,selectionVersion,from,to')||output.scope.companyId!==identity.externalId||output.scope?.storeId!==m.scope.storeId||output.scope?.currency!==m.scope.currency||output.scope?.from!==m.scope.from||output.scope?.to!==m.scope.to||output.scope?.selectionVersion!==m.versionId||output.scope?.timeZone!=='Europe/London')return false;
 if(!Array.isArray(output.facts)||output.facts.length!==keys.length)return false;
 for(let i=0;i<keys.length;i++){const f=output.facts[i],k=keys[i];if(!exact(f,'key,label,currentPence,priorPence,changePence,currentMetricId,priorMetricId,evidenceRefs')||f.key!==k||f.currentPence!==amount(m,k)||!Number.isSafeInteger(f.currentPence))return false;if(f.priorPence!==null&&(!priorBinding||!Number.isSafeInteger(f.priorPence)||!Number.isSafeInteger(f.changePence)||f.changePence!==f.currentPence-f.priorPence))return false;}
 if(!Array.isArray(output.sources)||output.sources.length!==(priorBinding?2:1)||output.sources.some(s=>!exact(s,'id,ref,from,to,reportVersion,sourceVersion,formulaVersion,observedAt,dataThrough')))return false;
 const current=output.sources.find(s=>s.id==='current-history');if(!current||current.reportVersion!==m.versionId||current.sourceVersion!==m.costRevision||current.from!==m.scope.from||current.to!==m.scope.to||current.ref!==`history-v2:${m.versionId}`||current.formulaVersion!==PROFIT_EVIDENCE_VERSION||current.observedAt!==m.metadata.observedAt||current.dataThrough!==m.scope.to)return false;
 if(priorBinding){const p=output.sources.find(s=>s.id==='prior-history');if(!p||p.reportVersion!==priorBinding.financialVersionId||p.sourceVersion!==priorBinding.costRevision||p.from!==priorBinding.from||p.to!==priorBinding.to||p.ref!==`history-v2:${priorBinding.financialVersionId}`||p.observedAt!==priorBinding.observedAt||p.formulaVersion!==PROFIT_EVIDENCE_VERSION||p.dataThrough!==priorBinding.to)return false;}
 return typeof output.headline==='string'&&typeof output.explanation==='string'&&JSON.stringify(output).length<=131072;
}
export function validatePreparedHistoryCfoAnalysisEvidence(e,m,sourceGeneration){
 try{
 if(exact(e,'contract,status')&&e.contract===CONTRACT&&e.status==='unavailable')return true;
 if(!exact(e,'contract,status,sourceGeneration,policyVersion,formulaVersion,current,prior,currentOnly,withPrior')||e.contract!==CONTRACT||e.status!=='prepared'||e.sourceGeneration!==sourceGeneration||e.policyVersion!==POLICY_VERSION.version||e.formulaVersion!==PROFIT_EVIDENCE_VERSION||!same(e.current,binding(m))||!outputValid(e.currentOnly,m,null))return false;
 if(e.prior===null)return e.withPrior===null;
 return exact(e.prior,'financialVersionId,salesRevision,costRevision,observedAt,from,to')&&immediatelyPrior(m,e.prior)&&outputValid(e.withPrior,m,e.prior);
 }catch{return false;}
}
/** Fresh access/generation/exact-source acceptance is the reader's responsibility.
 * Stored text is accepted only through canonical preparation and the guarded
 * publisher; a body hash alone does not establish access or source authority.
 * A missing/revoked prior never suppresses independently valid current facts. */
export function createPreparedHistoryCfoAnalysis(record,{prior=null,now=new Date()}={}){
 const e=record.analysisEvidence,m=record.monthly;
 if(!validatePreparedHistoryCfoAnalysisEvidence(e,m,record.sourceGeneration)||e.status!=='prepared'||!(now instanceof Date)||!Number.isFinite(+now)||m.scope.to>=historyToday(now)||Date.parse(m.metadata.observedAt)>+now)return null;
 if(prior&&e.prior&&prior.sourceGeneration===record.sourceGeneration&&same(binding(prior.monthly),e.prior)&&prior.monthly.scope.storeId===m.scope.storeId&&prior.monthly.scope.currency===m.scope.currency&&e.withPrior){
  if(e.withPrior.facts.some(f=>f.priorPence!==amount(prior.monthly,f.key)))return null;
  return structuredClone(e.withPrior);
 }
 return structuredClone(e.currentOnly);
}
