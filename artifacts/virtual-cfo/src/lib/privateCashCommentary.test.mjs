import test from 'node:test';import assert from 'node:assert/strict';
import {privateCashMonth,privateCashPreview,privateCashReadSelection,privateCashSourceBinding} from './privateCashCommentary.ts';
import {composeHistoryMonth} from './v11/history-composition.ts';
import {generate,summarise} from '../../../../experiments/synthetic-company/generator.mjs';
import {createSyntheticCashSource,EXISTING_CAPITAL_ASSUMPTION} from '../../../../experiments/synthetic-company/cash-source-model.mjs';
import {historySourceAsOf} from '../../../../experiments/synthetic-company/history-context.mjs';
const storeId='d7500000-0000-4000-8000-000000000009',now=new Date('2026-12-03T12:00:00Z'),observedAt='2026-11-20T11:00:00Z';
// Generated fictional canonical source, never a live record or model result.
const fixture=generate({from:'2024-11-01',asOf:'2026-11-01'}),cashSource=createSyntheticCashSource(fixture,{openingCapital:EXISTING_CAPITAL_ASSUMPTION,observedAt});
function pair(month){
 const from=`2026-${month}-01`,to=`2026-${month}-${month==='09'?'30':'31'}`,versionId=`00000000-0000-4000-8000-0000000000${month}`,scope={storeId,currency:'GBP',from,to},t=summarise(fixture,from,to),selection={storeId,currency:'GBP',timezone:'Europe/London',edition:'synthetic-history-v2-2026-11',anchor:'2024-11-01',versionId,period:{from,to}};
 const raw={state:'supported',contract:'history-v2-proposal',versionId,snapshotId:versionId,scope,salesRevision:'a'.repeat(64),costRevision:'b'.repeat(64),metadata:{versionId,edition:selection.edition,anchor:selection.anchor,sourceAsOf:historySourceAsOf(to),observedAt,formulaVersion:'night-scout-v11-2026-10-30',sourceBasis:'synthetic-local',verification:'canonical-source-revision-only'},sales:{grossProductSales:t.gross,discounts:t.discounts,netProductSales:t.netProduct,netShipping:t.shipping,originalOrders:t.orders,aov:{value:(t.gross-t.discounts)/t.orders,reason:null},provenance:scope},components:{cogs:t.cogs,variableCosts:t.variableCosts,advertising:t.marketing,overheadIncludingDA:t.overheads,depreciationAmortisation:t.da},profit:{state:'complete',grossProfit:t.grossProfit,contributionBeforeMarketing:t.contribution+t.marketing,contribution:t.contribution,ebitda:t.ebitda}};
 const prepared=cashSource.month({...scope,now}),source=Object.fromEntries(['contract','sourceBasis','profile','anchor','from','to','sourceRevision','mappingVersion','sourcePrefixHash','bankLedgerHash'].map(k=>[k,prepared.sourceManifest[k]]));
 const cash={state:'supported',contract:'reviewed-supplement-v1',snapshotId:`10000000-0000-4000-8000-0000000000${month}`,kind:'cash',scope:{...scope,timezone:'Europe/London'},financialVersionId:versionId,salesRevision:raw.salesRevision,costRevision:raw.costRevision,sourceBasis:'synthetic-local',observedAt,payload:{evidence:prepared.evidence,source}};
 return {month:composeHistoryMonth(raw,selection),cash,raw,selection};
}
const current=pair('10'),previous=pair('09'),sources=privateCashSourceBinding(current.month,current.cash,previous.month,previous.cash,now);
assert(sources);
const scope=privateCashMonth(storeId,'2026-10'),raw=()=>({contract:'cash-insight-preview-v2',expiresAt:'2099-01-01T00:00:00Z',state:'supported',sources:structuredClone(sources),scope:{...scope,timezone:'Europe/London'},verification:'member-authorised-current-selected-read-snapshot',availableCauseIds:['supplierCredit','providerSettlements'],selectedCauseIds:[],commentary:{text:'A private application paragraph.',status:'requires-human-review',canPublish:false,author:'application-rendered'},checkedAt:'2026-12-03T11:00:00Z'});
const check=(r=raw(),ids=[],expected=sources)=>privateCashPreview(r,scope,ids,expected,+now);
test('accepted monthly source pair binds only four immutable source UUIDs',()=>{
 assert(Object.isFrozen(sources));assert(Object.isFrozen(sources.current));assert.equal(Object.keys(sources).sort().join(','),'current,previous');
 assert.deepEqual(sources,{current:{financialVersionId:current.month.selection.versionId,cashSnapshotId:current.cash.snapshotId},previous:{financialVersionId:previous.month.selection.versionId,cashSnapshotId:previous.cash.snapshotId}});
 assert(check());assert.equal(check(raw(),[],structuredClone(sources)),null);
});
test('missing, stale, wrong-scope and mismatched revision inputs cannot supply accepted identities',()=>{
 for(const side of ['current','previous'])for(const mutate of [p=>p.month=null,p=>p.month.input.freshness='stale',p=>p.month.input.access='denied',p=>p.month.selection.period.from='2026-11-01',p=>p.month.evidence.verification='constituent-source-revisions',p=>p.cash=null,p=>p.cash.state='unavailable',p=>p.cash.snapshotId='bad',p=>p.cash.financialVersionId='00000000-0000-4000-8000-000000000099',p=>p.cash.salesRevision='c'.repeat(64),p=>p.cash.costRevision='c'.repeat(64),p=>p.cash.observedAt='2099-01-01T00:00:00Z',p=>p.cash.payload.evidence.accounts[0].closing++]){
  const c=structuredClone(current),p=structuredClone(previous);mutate(side==='current'?c:p);assert.equal(privateCashSourceBinding(c.month,c.cash,p.month,p.cash,now),null);
 }
});
test('month input creates exact calendar scope, never versions or evidence pins',()=>{assert.deepEqual(scope,{storeId,currency:'GBP',from:'2026-10-01',to:'2026-10-31'});assert.equal(privateCashMonth('x','2026-02')?.to,'2026-02-28');for(const m of ['2026-13','2026-00','2026-1','2026-10-01','','2026-10&versionId=forged'])assert.equal(privateCashMonth('x',m),null);assert.equal(privateCashMonth('','2026-10'),null);});
test('each response financial or cash source must equal its accepted current or previous counterpart',()=>{
 for(const side of ['current','previous'])for(const key of ['financialVersionId','cashSnapshotId']){const r=raw();r.sources[side][key]='90000000-0000-4000-8000-000000000099';assert.equal(check(r),null);}
 for(const mutate of [r=>delete r.sources,r=>r.contract='cash-insight-preview-v1',r=>r.sources.current.bodyHash='not-public',r=>r.sources.registry={},r=>r.sources.previous.cashSnapshotId='bad']){const r=raw();mutate(r);assert.equal(check(r),null);}
 const changedCash=structuredClone(current.cash);changedCash.snapshotId='90000000-0000-4000-8000-000000000099';const next=privateCashSourceBinding(current.month,changedCash,previous.month,previous.cash,now);assert(next);assert.equal(check(raw(),[],next),null);
});
test('company,period,selection,authoritylabel mismatch hides paragraph',()=>{for(const mutate of [r=>r.scope.storeId='other',r=>r.scope.from='2026-09-01',r=>r.selectedCauseIds=['supplierCredit'],r=>r.commentary.canPublish=true,r=>r.commentary.author='ChatGPT',r=>r.commentary.status='accepted',r=>r.state='withheld',r=>r.checkedAt='bad',r=>r.availableCauseIds=['invented'],r=>r.availableCauseIds=['supplierCredit','supplierCredit']]){const r=raw();mutate(r);assert.equal(check(r),null);}});
test('exact selected compatible IDs required, never stale cause choice',()=>{const r=raw();r.selectedCauseIds=['supplierCredit'];assert(check(r,['supplierCredit']));assert.equal(check(r,['providerSettlements']),null);});
test('extra records or private fields reject; accepted projection owns its nested source objects',()=>{for(const mutate of [r=>r.rawRecords=[],r=>r.scope.versionId='forged',r=>r.commentary.evidencePins={}]){const r=raw();mutate(r);assert.equal(check(r),null);}const r=raw(),checked=check(r);assert(checked);assert.notEqual(checked,r);assert.notEqual(checked.sources.current,r.sources.current);assert.notEqual(checked.commentary,r.commentary);assert.equal(check({...raw(),checkedAt:'2099-01-01T00:00:00Z'}),null);});
const auth={status:'ready',userId:'fixture-user',storeId,revision:1},context={enabled:true,sourceReady:true,expectedSources:sources};
test('review read identity is default off and requires matching ready authority and accepted sources',()=>{
 assert.equal(privateCashReadSelection(auth,scope,[]),null);
 for(const change of [{enabled:false},{sourceReady:false},{expectedSources:null},{expectedSources:structuredClone(sources)},{expectedSources:undefined,evidenceKey:'arbitrary-key'}])assert.equal(privateCashReadSelection(auth,scope,[],{...context,...change}),null);
 for(const change of [{status:'checking'},{status:'signed-out'},{storeId:'other'},{userId:null},{revision:NaN}])assert.equal(privateCashReadSelection({...auth,...change},scope,[],context),null);
 for(const change of [{from:'2026-11-01'},{to:'2026-10-30'},{currency:'USD'},{storeId:'other'}])assert.equal(privateCashReadSelection(auth,{...scope,...change},[],context),null);
 assert.equal(privateCashReadSelection(auth,null,[],context),null);
});
test('same-date source and authority changes produce distinct copied read identities',()=>{
 const changed=structuredClone(current.cash);changed.snapshotId='90000000-0000-4000-8000-000000000099';const nextSources=privateCashSourceBinding(current.month,changed,previous.month,previous.cash,now),first=privateCashReadSelection(auth,scope,['supplierCredit'],context);assert(first);
 for(const next of [privateCashReadSelection({...auth,revision:2},scope,['supplierCredit'],context),privateCashReadSelection(auth,scope,['supplierCredit'],{...context,expectedSources:nextSources}),privateCashReadSelection({...auth,userId:'second-user'},scope,['supplierCredit'],context),privateCashReadSelection(auth,scope,[],context)])assert.notDeepEqual(next,first);
 const source={...scope},ids=['supplierCredit'],read=privateCashReadSelection(auth,source,ids,context);source.from='2026-11-01';ids[0]='other';assert.equal(read.scope.from,'2026-10-01');assert.deepEqual(read.ids,['supplierCredit']);
 for(const ids of [['supplierCredit','supplierCredit'],['unknown'],['stock','debtors','other']])assert.equal(privateCashReadSelection(auth,scope,ids,context),null);
});

import {readPrivateCashSources} from './privateCashSources.ts';
test('private loader resolves selected monthly versions and original supplements through existing contracts',async()=>{
 const availability={contract:'history-availability-v2',verification:'sealed-candidates-only',requiresReadValidation:true,storeId,currency:'GBP',timezone:'Europe/London',edition:'synthetic-history-v2-2026-11',anchor:'2024-11-01',months:[previous,current].map(p=>({...p.selection.period,snapshotId:p.selection.versionId,versionId:p.selection.versionId,versions:[{versionId:p.selection.versionId,status:'selected',kind:'base'}]}))},calls=[];
 const read=async(path,q)=>{calls.push([path,q]);if(path.endsWith('/months'))return availability;const p=q.from==='2026-10-01'?current:previous;assert.equal(q.versionId,p.selection.versionId);return path==='/api/history-reporting'?p.raw:p.cash;};
 assert.deepEqual(await readPrivateCashSources(storeId,read,new AbortController().signal),sources);assert.equal(calls.length,5);assert.equal(calls.filter(([p])=>p==='/api/supplemental-reporting').length,2);
 availability.months[0].versions[0].status='invalidated';await assert.rejects(readPrivateCashSources(storeId,read,new AbortController().signal));
 const abort=new AbortController();await assert.rejects(readPrivateCashSources(storeId,async()=>{abort.abort();return availability;},abort.signal));
});

test('missing invalid and expired cutoff hides the response at the exact boundary',()=>{for(const expiresAt of [undefined,'bad','2026-02-30T00:00:00Z',now.toISOString(),new Date(+now-1).toISOString()])assert.equal(check({...raw(),expiresAt}),null);assert(check({...raw(),expiresAt:new Date(+now+1).toISOString()}));});

test('mixed authorship is explicit POST-only and obsolete fully generated label is refused',()=>{
 const r=raw();r.commentary.author='application-opening-chatgpt-draft-private-unaccepted';r.commentary.status='private-unaccepted';assert.equal(check(r),null);
 assert.equal(privateCashPreview(r,scope,[],sources,+now,true)?.commentary.author,'application-opening-chatgpt-draft-private-unaccepted');
 r.commentary.author='chatgpt-generated-unreviewed';assert.equal(privateCashPreview(r,scope,[],sources,+now,true),null);
 assert.equal(privateCashPreview(raw(),scope,[],sources,+now,true)?.commentary.author,'application-rendered');
});

test('private unaccepted status is inseparable from mixed authorship and never accepted in GET mode',()=>{
 const r=raw();r.commentary.status='private-unaccepted';assert.equal(privateCashPreview(r,scope,[],sources,+now,true),null);
 r.commentary.author='application-opening-chatgpt-draft-private-unaccepted';assert.equal(check(r),null);assert.equal(privateCashPreview(r,scope,[],sources,+now,true)?.commentary.status,'private-unaccepted');
 for(const status of ['requires-human-review','accepted','approved']){r.commentary.status=status;assert.equal(privateCashPreview(r,scope,[],sources,+now,true),null);}
});

test('rejected diagnostic client projection is manual-only, exact and never promoted',()=>{
 const r=raw();r.commentary={text:'Rejected diagnostic only.',status:'rejected-diagnostic-only',author:'application-opening-chatgpt-rejected-diagnostic',reason:'tail-quantity',canPublish:false};assert.equal(check(r),null);assert.deepEqual(privateCashPreview(r,scope,[],sources,+now,true)?.commentary,r.commentary);
 for(const mutate of [x=>x.reason='unknown',x=>delete x.reason,x=>x.extra='private',x=>x.status='private-unaccepted',x=>x.canPublish=true,x=>x.text='x'.repeat(1801),x=>x.text+='\u200b',x=>x.text+='\u2028',x=>x.text+='\u2029']){const bad=structuredClone(r);mutate(bad.commentary);assert.equal(privateCashPreview(bad,scope,[],sources,+now,true),null);}
});
