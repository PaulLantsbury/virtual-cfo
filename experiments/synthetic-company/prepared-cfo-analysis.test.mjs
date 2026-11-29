import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
import {createHistoryRehearsal,importHistory} from './history-rehearsal.mjs';
import {readHistoryAnalysisInTransaction} from './history-reader.mjs';
import {prepareReportingSet} from './prepared-reporting-refresh.mjs';
import {createPreparedHistoryCfoAnalysis,validatePreparedHistoryCfoAnalysisEvidence} from './prepared-cfo-analysis.mjs';
const now=()=>new Date('2026-11-29T12:00:00.000Z');
test('prepared deterministic comparison equals existing canonical engine and withholds stale or changed prior',{timeout:60000},async()=>{
 const h=await createHistoryRehearsal({withLoadedJanuary:false,now});try{await importHistory(h,{from:'2025-01-01',asOf:'2025-03-01'});await h.db.exec(await readFile(new URL('./supplemental-schema.sql',import.meta.url),'utf8'));await h.db.exec(await readFile(new URL('./prepared-reporting-schema.sql',import.meta.url),'utf8'));const bundle=await prepareReportingSet(h.db,{storeId:h.storeId,currency:'GBP'},{now});const [jan,feb]=bundle.records;
 for(const record of [jan,feb])assert.equal(validatePreparedHistoryCfoAnalysisEvidence(record.analysisEvidence,record.monthly,record.sourceGeneration),true);
 assert.equal(jan.analysisEvidence.status,'prepared');assert.equal(feb.analysisEvidence.status,'prepared');
 for(const [record,prior]of [[jan,null],[feb,jan]]){const wire=await h.db.transaction(tx=>readHistoryAnalysisInTransaction(tx,record.scope,{selection:{edition:record.edition,versionId:record.financialVersionId},now}));assert.deepEqual(createPreparedHistoryCfoAnalysis(record,{prior,now:now()}),JSON.parse(JSON.stringify(wire.analysis)));}
 assert.equal(createPreparedHistoryCfoAnalysis(feb,{prior:jan,now:now()}).status,'ready');assert.equal(createPreparedHistoryCfoAnalysis(feb,{now:now()}).reason,'incomplete-comparable-evidence');
 const policy=structuredClone(feb);policy.analysisEvidence.policyVersion='unapproved';assert.equal(createPreparedHistoryCfoAnalysis(policy,{prior:jan,now:now()}),null);
 const changed=structuredClone(jan);changed.monthly.costRevision='f'.repeat(64);assert.equal(createPreparedHistoryCfoAnalysis(feb,{prior:changed,now:now()}).reason,'incomplete-comparable-evidence');
 const invented=structuredClone(feb);invented.analysisEvidence.withPrior.facts[0].priorPence++;invented.analysisEvidence.withPrior.facts[0].changePence--;assert.equal(createPreparedHistoryCfoAnalysis(invented,{prior:jan,now:now()}),null);
 assert.doesNotMatch(JSON.stringify(feb.analysisEvidence),/salesManifest|postings|costEvidence|profitInput|sourceEvents/);
 }finally{await h.db.close();}
});
