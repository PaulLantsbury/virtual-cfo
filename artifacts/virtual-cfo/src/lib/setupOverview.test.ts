import test from 'node:test';
import assert from 'node:assert/strict';
import {setupOverview} from './setupOverview.ts';
import {parseXeroMerchantReadiness} from './xeroMerchantReadiness.ts';
const raw={storeId:'a',connection:{status:'active',scopeVersion:'read-only-v1',createdAt:'2026-12-01T00:00:00.000Z',lastSuccessAt:null,lastFailureAt:null,mappingReviewRequired:false},evidenceState:'ready',evidenceRetrievedAt:'2026-12-01T00:00:00.000Z'};
test('saved snapshot never becomes a whole-business or refresh all-clear',()=>{
 const result=setupOverview('a',parseXeroMerchantReadiness(raw),false,false);
 assert.match(result.title,/snapshot is saved/);assert.match(result.detail,/not a check of every connection/);assert.match(result.detail,/not.*promise/);assert.doesNotMatch(result.title,/all clear|up to date/i);
});
test('other-store data, missing records and failed checks never imply a connection',()=>{
 for(const args of [['b',parseXeroMerchantReadiness(raw),false,false],['a',null,false,false],['a',parseXeroMerchantReadiness(raw),false,true]] as const){const r=setupOverview(...args);assert.equal(r.tone,'warning');assert.match(r.title,/Review your connections/);}
 assert.match(setupOverview(null,parseXeroMerchantReadiness(raw),false,false).title,/Choose a business/);
});
test('mapping review and inactive connections take priority over saved evidence',()=>{
 const mapping=setupOverview('a',parseXeroMerchantReadiness({...raw,connection:{...raw.connection,mappingReviewRequired:true}}),false,false);assert.equal(mapping.title,'Review Xero mapping');assert.equal(mapping.tone,'warning');
 const reconnect=setupOverview('a',parseXeroMerchantReadiness({...raw,connection:{...raw.connection,status:'reauthorization_required'}}),false,false);assert.equal(reconnect.title,'Xero needs reconnection');
});
test('pending status does not display a cached positive verdict',()=>{
 const r=setupOverview('a',parseXeroMerchantReadiness(raw),true,false);assert.match(r.title,/Checking/);assert.equal(r.tone,'neutral');
 for(const evidenceState of ['stale','denied','review_required'] as const)assert.equal(setupOverview('a',parseXeroMerchantReadiness({...raw,evidenceState,evidenceRetrievedAt:null}),false,false).tone,'warning');
});
