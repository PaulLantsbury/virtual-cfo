/** Exact opt-in catalogue extension. The original default-deny validator remains
 * unchanged; only independently pinned, explicitly enumerated additions pass. */
import {readFile} from 'node:fs/promises';
import {capabilityDigest} from './daily-capability-preflight.mjs';
import {prepareStatisticsCatalogQuery,validateDailyPreflightWithStatistics,validateStatisticsCompatibility,statisticsDigest} from './daily-statistics-compatibility.mjs';
export const PREPARED_REFRESH_ROLE='daily_prepared_refresh';
export const PREPARED_SOURCE_READS=Object.freeze(['contracts','events','orders','refunds','lines','returns','coverage','seals','invalidations','correction_proposals','correction_reviews','correction_overlays','correction_versions','correction_selections','version_heads']);
const key=t=>t.schema+'.'+t.name;
const exact=(x,ks)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===[...ks].sort().join(',');
export function validatePreparedRefreshExpected(e){
 const hasInitial=!!e&&Object.hasOwn(e,'initialPublication');
 if(!exact(e,hasInitial?['role','catalogHash','reviewAccepted','initialPublication']:['role','catalogHash','reviewAccepted'])||e.role!==PREPARED_REFRESH_ROLE||!(/^[a-f0-9]{64}$/.test(e.catalogHash))||e.reviewAccepted!==true)return false;
 if(!hasInitial)return true;
 const p=e.initialPublication;if(!exact(p,['sourceGeneration','throughDay'])||typeof p.sourceGeneration!=='string'||!(/^[1-9]\d{0,18}$/.test(p.sourceGeneration))||BigInt(p.sourceGeneration)>9223372036854775807n||typeof p.throughDay!=='string'||!(/^\d{4}-\d{2}-\d{2}$/.test(p.throughDay)))return false;
 const stamp=Date.parse(p.throughDay+'T12:00:00Z');return Number.isFinite(stamp)&&new Date(stamp).toISOString().slice(0,10)===p.throughDay&&p.throughDay>='2024-11-01';
}
export function validatePreparedRefreshCatalogue(observed,expected,ordinary,statisticsObserved){
 const findings=[],check=(ok,reason)=>{if(!ok)findings.push(reason);};const e=expected?.preparedRefresh;
 check(validatePreparedRefreshExpected(e),'reviewed-prepared-refresh-capability-required');
 check(observed&&statisticsDigest(observed)===e?.catalogHash,'reviewed-prepared-catalogue-differs');
 const r=observed?.role;check(exact(r,['name','login','superuser','bypassRls','inherit','replication','createRole','createDb'])&&r.name===PREPARED_REFRESH_ROLE&&Object.entries(r).every(([k,v])=>k==='name'||v===false),'prepared-nonlogin-nonbypass-role-required');
 const loginEdges=(expected?.memberships??[]).filter(m=>m.role===PREPARED_REFRESH_ROLE);check(loginEdges.length===1,'one-prepared-runtime-set-membership-required');const runtime=loginEdges[0]?.member;
 const edges=observed?.memberships??[];check(edges.some(m=>m.role===PREPARED_REFRESH_ROLE&&m.member===runtime&&m.adminOption===false&&m.inheritOption===false&&m.setOption===true),'prepared-runtime-membership-differs');
 check(edges.every(m=>m.role===PREPARED_REFRESH_ROLE&&((m.member===runtime&&!m.adminOption&&!m.inheritOption&&m.setOption)||(m.member===expected?.managementRole?.name&&m.adminOption&&!m.inheritOption&&!m.setOption))),'unreviewed-prepared-role-membership');
 check(Array.isArray(observed?.unsafeCreate)&&observed.unsafeCreate.length===0&&observed.databaseCreate===false,'prepared-create-authority-forbidden');
 check(Array.isArray(observed?.unsafeSequencePrivileges)&&observed.unsafeSequencePrivileges.length===0,'prepared-sequence-authority-forbidden');
 const observedOptIn=expected?.observedRefresh;
 check(observedOptIn===undefined||exact(observedOptIn,['reviewAccepted','catalogHash'])&&observedOptIn.reviewAccepted===true&&/^[a-f0-9]{64}$/.test(observedOptIn.catalogHash),'exact-reviewed-observed-opt-in-required');
 const definers=observed?.securityDefinerExecute;
 if(observedOptIn?.reviewAccepted===true){
  const signatures=['daily_refresh_input:','publish_daily:jsonb, text, jsonb'];
  check(Array.isArray(definers)&&definers.length===2&&signatures.every(signature=>definers.filter(f=>f.schema==='finance_observed_supplement_v1'&&f.name+':'+f.arguments===signature&&typeof f.definition==='string'&&f.definition.length>0&&typeof f.owner==='string'&&f.owner!==PREPARED_REFRESH_ROLE&&typeof f.acl==='string').length===1),'exact-observed-security-definer-capability-required');
 }else check(Array.isArray(definers)&&definers.length===0,'prepared-security-definer-execute-forbidden');
 const stats=expected?.statisticsCompatibility?validateStatisticsCompatibility(statisticsObserved,expected.statisticsCompatibility,[expected.callerRole,expected.ownerRole,...new Set((expected.memberships??[]).map(m=>m.member)),PREPARED_REFRESH_ROLE]):null;
 const allowedStats=stats?.state==='reviewed-public-statistics-metadata-only'?stats.allowedRelations:[];if(stats)check(stats.findings.length===0,'prepared-statistics-profile-differs');
 const requiredProtections=new Set(PREPARED_SOURCE_READS.map(n=>'finance_history_v2.'+n).concat(['finance_history_v2.source_generations','finance_history_v2.prepared_months','finance_history_v2.prepared_sets','finance_history_v2.runs','finance_history_v2.correction_receipts','finance_review_supplement_v1.snapshots','public.stores']));check(Array.isArray(observed?.protections),'prepared-source-protection-audit-required');for(const p of observed?.protections??[]){requiredProtections.delete(key(p));check(p.rls===true&&p.owner!==PREPARED_REFRESH_ROLE&&p.owner!==expected.ownerRole&&p.owner!==expected.callerRole&&Array.isArray(p.policies)&&Array.isArray(p.triggers)&&Array.isArray(p.constraints),'prepared-source-protection-shape-differs:'+key(p));}check(requiredProtections.size===0,'prepared-source-protection-missing');
 const privileges=observed?.privileges;check(Array.isArray(privileges),'prepared-effective-privilege-audit-required');
 const need=new Set(PREPARED_SOURCE_READS.map(n=>'finance_history_v2.'+n).concat(['finance_history_v2.source_generations','finance_history_v2.prepared_months','finance_history_v2.prepared_sets','public.stores']));
 for(const t of privileges??[]){const k=key(t);need.delete(k);check(!t.deleteTruncate&&!t.control&&t.kind==='r'||allowedStats.includes(k)&&t.kind==='v'&&!t.deleteTruncate&&!t.control,'prepared-control-or-relation-kind-forbidden:'+k);
 const u=t.updateColumns??[],i=t.insertColumns??[];
 if(t.schema==='finance_history_v2'&&PREPARED_SOURCE_READS.includes(t.name))check(t.rls===true&&t.select===true&&!t.insert&&i.length===0&&u.length===0,'prepared-source-read-only-required:'+k);
 else if(k==='finance_history_v2.source_generations')check(t.rls===true&&t.select===true&&!t.insert&&i.length===0&&JSON.stringify(u)==='["generation"]','prepared-generation-lock-only-required');
 else if(['finance_history_v2.prepared_months','finance_history_v2.prepared_sets'].includes(k))check(t.rls===true&&t.select===true&&t.insert===true&&u.length===0,'prepared-derived-insert-only-required:'+k);
 else if(k==='public.stores')check(t.rls===true&&!t.select&&!t.insert&&i.length===0&&u.length===0&&JSON.stringify(t.selectColumns)==='["currency_code","id","timezone"]','prepared-store-metadata-columns-only-required');
 else check(allowedStats.includes(k)&&t.select&&!t.insert&&i.length===0&&u.length===0,'unrelated-prepared-authority-forbidden:'+k);
 }
 check(need.size===0,'prepared-required-source-privilege-missing');
 const generation=ordinary?.tables?.find(t=>key(t)==='finance_history_v2.source_generations');check(generation&&generation.kind==='r'&&generation.rls===true&&generation.owner!==expected.ownerRole&&generation.owner!==expected.callerRole&&generation.ownerSelect===true&&generation.ownerInsert===true&&generation.ownerDeleteTruncate===false&&JSON.stringify(generation.ownerUpdateColumns)==='["generation"]'&&!generation.callerSelect&&!generation.callerColumnSelect&&!generation.callerDml&&!generation.callerColumnUpdate,'daily-owner-scoped-generation-only-required');
 return {state:findings.length?'blocked':'prepared-catalogue-reviewed',findings};
}
export async function preparePreparedCatalogQuery(ordinarySql,expected){
 const base=await prepareStatisticsCatalogQuery(ordinarySql,expected);if(!expected?.preparedRefresh)return base;
 if(!validatePreparedRefreshExpected(expected.preparedRefresh))throw Error('Reviewed prepared refresh metadata required');
 if(expected.statisticsCompatibility)base.values[3]=[...new Set([...base.values[3],PREPARED_REFRESH_ROLE])];
 const index=base.values.length+1,extra=(await readFile(new URL('./daily-prepared-preflight.sql',import.meta.url),'utf8')).replaceAll('$1::text',()=>'$'+index+'::text');base.values.push(PREPARED_REFRESH_ROLE);
 return {sql:`SELECT ordinary.preflight${expected.statisticsCompatibility?',ordinary.statistics_preflight':''},prepared.prepared_preflight FROM (${base.sql.trim().replace(/;$/,'')}) ordinary CROSS JOIN (${extra.trim().replace(/;$/,'')}) prepared`,values:base.values};
}
/** Pin and subtract only the explicit observed extension before the unchanged
 * financial validator. Exact new protection/ACL hashes require separate review. */
export function observedCatalogueExtension(observed){
 // Version 1 retains the reviewed binding order; database scan order is not authority.
 const names=['finance_history_v2.prepared_sets','finance_observed_supplement_v1.snapshots','finance_history_v2.correction_versions','finance_review_supplement_v1.snapshots'];
 const signatures=['guard_prefix_insert:','daily_refresh_input:','publish_daily:jsonb, text, jsonb'];
 const ordered=(items,order,identity)=>items.slice().sort((a,b)=>{
  const rank=x=>{const i=order.indexOf(identity(x));return i<0?order.length:i;};
  const difference=rank(a)-rank(b);if(difference)return difference;
  const left=identity(a),right=identity(b);if(left!==right)return left<right?-1:1;
  const leftDigest=statisticsDigest(a),rightDigest=statisticsDigest(b);return leftDigest<rightDigest?-1:leftDigest>rightDigest?1:0;
 });
 return {tables:ordered((observed?.tables??[]).filter(t=>names.includes(key(t))),names,key),definers:ordered((observed?.unsafeSecurityDefinerExecute??[]).filter(f=>f.schema==='finance_observed_supplement_v1'),signatures,f=>f.name+':'+f.arguments),schemaGrants:ordered((observed?.schemaPrivileges??[]).filter(g=>g.grantee==='night_scout_review_service'),['USAGE'],g=>g.privilege)};
}
function admitObservedExtension(observed,expected){
 if(!expected?.observedRefresh)return {observed,findings:[]};
 const extension=observedCatalogueExtension(observed),findings=[];
 const check=(ok,m)=>{if(!ok)findings.push(m);};
 check(statisticsDigest(extension)===expected.observedRefresh.catalogHash,'reviewed-observed-extension-catalogue-differs');
 const names=['finance_observed_supplement_v1.snapshots','finance_history_v2.prepared_sets','finance_review_supplement_v1.snapshots','finance_history_v2.correction_versions'];
 check(extension.tables.length===4&&names.every(n=>extension.tables.filter(t=>key(t)===n).length===1),'observed-extension-relations-required');
 for(const t of extension.tables)check(t.kind==='r'&&t.rls===true&&![expected.ownerRole,expected.callerRole,PREPARED_REFRESH_ROLE].includes(t.owner)&&t.ownerSelect===true&&!t.callerSelect&&!t.callerColumnSelect&&!t.callerDml&&!t.callerColumnUpdate&&!t.ownerDeleteTruncate&&!t.unexpectedControlPrivileges&&(t.ownerUpdateColumns??[]).length===0&&t.ownerInsert===(key(t)==='finance_observed_supplement_v1.snapshots')&&(!t.ownerColumnInsert||t.ownerInsert),'observed-owner-authority-differs:'+key(t));
 const signatures=['daily_refresh_input:','publish_daily:jsonb, text, jsonb','guard_prefix_insert:'];
 check(extension.definers.length===3&&signatures.every(sig=>extension.definers.filter(f=>f.principal===expected.ownerRole&&f.name+':'+f.arguments===sig).length===1),'observed-owner-definer-authority-differs');
 check(extension.schemaGrants.length===1&&extension.schemaGrants[0].privilege==='USAGE','observed-reporting-schema-usage-only');
 return {findings,observed:{...observed,tables:(observed?.tables??[]).map(t=>names.includes(key(t))?{...t,ownerSelect:false,ownerColumnSelect:false,ownerInsert:false,ownerColumnInsert:false}:t),unsafeSecurityDefinerExecute:(observed?.unsafeSecurityDefinerExecute??[]).filter(f=>f.schema!=='finance_observed_supplement_v1'),schemaPrivileges:(observed?.schemaPrivileges??[]).filter(g=>g.grantee!=='night_scout_review_service')}};
}
export function validatePreparedDailyPreflight(observed,expected,statisticsObserved,preparedObserved){
 if(!expected?.preparedRefresh)return validateDailyPreflightWithStatistics(observed,expected,statisticsObserved);
 const extension=validatePreparedRefreshCatalogue(preparedObserved,expected,observed,statisticsObserved);
 if(extension.findings.length)return {state:'blocked',activationAllowed:false,findings:extension.findings};
 const observedExtension=admitObservedExtension(observed,expected);if(observedExtension.findings.length)return {state:'blocked',activationAllowed:false,findings:observedExtension.findings};observed=observedExtension.observed;
 const baseExpected={...expected,memberships:expected.memberships.filter(m=>m.role!==PREPARED_REFRESH_ROLE),managementMemberships:expected.managementMemberships?.filter(m=>m.role!==PREPARED_REFRESH_ROLE)};
 const adjusted={...observed,memberships:(observed.memberships??[]).filter(m=>m.role!==PREPARED_REFRESH_ROLE),managementMemberships:(observed.managementMemberships??[]).filter(m=>m.role!==PREPARED_REFRESH_ROLE),tables:(observed.tables??[]).map(t=>key(t)==='finance_history_v2.source_generations'?{...t,ownerSelect:false,ownerColumnSelect:false,ownerInsert:false,ownerColumnInsert:false,ownerUpdateColumns:[]}:t)};
 const stats=statisticsObserved?{...statisticsObserved,principals:statisticsObserved.principals?.filter(p=>p.name!==PREPARED_REFRESH_ROLE)}:statisticsObserved;
 return validateDailyPreflightWithStatistics(adjusted,baseExpected,stats);
}
export async function assertPreparedRefreshAdmission(client,binding){if(!validatePreparedRefreshExpected(binding?.expected?.preparedRefresh))throw Error('prepared-capability-review-required');const sql=await readFile(new URL('./daily-capability-preflight.sql',import.meta.url),'utf8'),q=await preparePreparedCatalogQuery(sql,binding.expected),row=(await client.query(q.sql,q.values)).rows[0];const result=validatePreparedDailyPreflight(row?.preflight,binding.expected,row?.statistics_preflight,row?.prepared_preflight);if(result.state!=='catalog-ready-for-separate-approval')throw Error('prepared-capability-catalogue-refused');return result;}

export const checkDailyPreparedCapability=assertPreparedRefreshAdmission;
