import test from 'node:test';import assert from 'node:assert/strict';
import {privateCashMonth,privateCashPreview} from './privateCashCommentary.ts';
const scope=privateCashMonth('fixture-store','2026-10');
const raw=()=>({contract:'cash-insight-preview-v1',state:'supported',scope:{...scope,timezone:'Europe/London'},verification:'member-authorised-current-selected-read-snapshot',availableCauseIds:['supplierCredit','providerSettlements'],selectedCauseIds:[],commentary:{text:'A private application paragraph.',status:'requires-human-review',canPublish:false,author:'application-rendered'},checkedAt:'2026-11-30T14:00:00Z'});
test('month input creates exact calendar scope, never versions or evidence pins',()=>{assert.deepEqual(scope,{storeId:'fixture-store',currency:'GBP',from:'2026-10-01',to:'2026-10-31'});assert.equal(privateCashMonth('x','2026-02')?.to,'2026-02-28');for(const m of ['2026-13','2026-00','2026-1','2026-10-01','', '2026-10&versionId=forged'])assert.equal(privateCashMonth('x',m),null);assert.equal(privateCashMonth('','2026-10'),null);});
test('matching private response is only a display projection, never approved advice',()=>{assert(privateCashPreview(raw(),scope,[]));});
test('company,period,selection,authoritylabel mismatch hides paragraph',()=>{for(const mutate of [r=>r.scope.storeId='other',r=>r.scope.from='2026-09-01',r=>r.selectedCauseIds=['supplierCredit'],r=>r.commentary.canPublish=true,r=>r.commentary.author='ChatGPT',r=>r.commentary.status='accepted',r=>r.state='withheld',r=>r.checkedAt='bad',r=>r.availableCauseIds=['invented'],r=>r.availableCauseIds=['supplierCredit','supplierCredit']]){const r=raw();mutate(r);assert.equal(privateCashPreview(r,scope,[]),null);}});
test('exact selected compatible IDs required, never stale cause choice',()=>{const r=raw();r.selectedCauseIds=['supplierCredit'];assert(privateCashPreview(r,scope,['supplierCredit']));assert.equal(privateCashPreview(r,scope,['providerSettlements']),null);});

test('extra record/pin fields are rejected, accepted projection is a fresh minimal copy',()=>{for(const mutate of [r=>r.rawRecords=[],r=>r.scope.versionId='forged',r=>r.commentary.evidencePins={}]){const r=raw();mutate(r);assert.equal(privateCashPreview(r,scope,[]),null);}const r=raw(),checked=privateCashPreview(r,scope,[]);assert(checked);assert.notEqual(checked,r);assert.notEqual(checked.commentary,r.commentary);assert.equal(privateCashPreview({...raw(),checkedAt:'2099-01-01T00:00:00Z'},scope,[]),null);});

import {privateCashReadSelection} from './privateCashCommentary.ts';
const acceptedScope={storeId:'d7500000-0000-4000-8000-000000000009',currency:'GBP',from:'2026-10-01',to:'2026-10-31'},auth={status:'ready',userId:'fixture-user',storeId:acceptedScope.storeId,revision:1},context={enabled:true,sourceReady:true,evidenceKey:'accepted-financial-and-cash-versions-1'};
test('review read identity is default off and requires matching ready authority and accepted sources',()=>{
 assert.equal(privateCashReadSelection(auth,acceptedScope,[]),null);
 for(const change of [{enabled:false},{sourceReady:false},{evidenceKey:null},{evidenceKey:''}])assert.equal(privateCashReadSelection(auth,acceptedScope,[],{...context,...change}),null);
 for(const change of [{status:'checking'},{status:'signed-out'},{storeId:'other'},{userId:null},{revision:NaN}])assert.equal(privateCashReadSelection({...auth,...change},acceptedScope,[],context),null);
 for(const change of [{from:'2026-11-01'},{to:'2026-10-30'},{currency:'USD'},{storeId:'other'}])assert.equal(privateCashReadSelection(auth,{...acceptedScope,...change},[],context),null);
 assert.equal(privateCashReadSelection(auth,null,[],context),null);
});
test('same-date source and authority changes produce distinct read identities with copied request preferences',()=>{
 const first=privateCashReadSelection(auth,acceptedScope,['supplierCredit'],context);assert(first);
 for(const next of [privateCashReadSelection({...auth,revision:2},acceptedScope,['supplierCredit'],context),privateCashReadSelection(auth,acceptedScope,['supplierCredit'],{...context,evidenceKey:'accepted-versions-2'}),privateCashReadSelection({...auth,userId:'second-user'},acceptedScope,['supplierCredit'],context),privateCashReadSelection(auth,acceptedScope,[],context)])assert.notDeepEqual(next,first);
 const source={...acceptedScope},ids=['supplierCredit'],read=privateCashReadSelection(auth,source,ids,context);source.from='2026-11-01';ids[0]='other';assert.equal(read.scope.from,'2026-10-01');assert.deepEqual(read.ids,['supplierCredit']);
 for(const ids of [['supplierCredit','supplierCredit'],['unknown'],['stock','debtors','other']])assert.equal(privateCashReadSelection(auth,acceptedScope,ids,context),null);
});
