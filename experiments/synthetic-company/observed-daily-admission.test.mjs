import test from 'node:test';import assert from 'node:assert/strict';
import {prepareDailyObservedSupplement} from './daily-observed-supplement.mjs';
import {validateAdmittedObservedRow} from './observed-daily-admission.mjs';
import {createObservedSupplementService} from './observed-supplement-reader.mjs';
import {OBSERVED_SUPPLEMENT_REVIEW as review} from './observed-supplement-review.mjs';
import {profitEvidenceDigest as digest} from '../financial-v1/profit-evidence-reader.mjs';
const now=new Date('2026-12-04T03:00:00.000Z');
// Offline model fixtures only. Runtime validator/reader never invokes this generator.
const base=prepareDailyObservedSupplement({pin:review.pin,observedAt:'2026-12-03T12:38:52.000Z'},{now});
assert.equal(base.bodyHash,review.bodyHash);
const next=prepareDailyObservedSupplement({pin:{...review.pin,sourceGeneration:'1500',throughDay:'2026-12-03'},observedAt:now.toISOString()},{now});
function row(){return {accepted_body:base.body,body:structuredClone(next.body),body_hash:next.bodyHash,source_generation:'1500',through_day:'2026-12-03',protections_intact:true,admitted_days:[{day:'2026-12-03',observed_day:{row:next.body.days.at(-1),eventPairs:next.sourceProof.days.at(-1).eventPairs}}]};}
test('finite admission advances without changing deployed review and retains same-day baseline after administrative generation advance',()=>{
 const r=row(),v=validateAdmittedObservedRow(r,review,{now});assert.equal(v.pin.sourceGeneration,'1500');assert.equal(v.prefixEventCount,97851+next.body.days.at(-1).sourceEventCount);
 const old={...r,body:base.body,body_hash:base.bodyHash,source_generation:'1320',through_day:'2026-12-02',admitted_days:[]};assert.ok(validateAdmittedObservedRow(old,review,{now}));
});
test('changed derived amounts with a recomputed hash, baseline, missing commitments and broken protections refuse',()=>{
 for(const alter of [r=>{r.body.days.at(-1).spend.advertising++;r.body.days.at(-1).spend.unallocated++;r.body_hash=digest(r.body);},r=>r.accepted_body={...base.body,observedAt:now.toISOString()},r=>r.protections_intact=false,r=>r.admitted_days=[],r=>r.admitted_days.push(r.admitted_days[0]),r=>r.body_hash='0'.repeat(64),r=>r.source_generation='1319',r=>r.through_day='2026-12-20']){const r=row();alter(r);assert.equal(validateAdmittedObservedRow(r,review,{now}),null);}
});
function service(r,{member=true}={}){
 const calls=[];const db={transaction:fn=>fn({exec:async sql=>calls.push(sql),query:async(sql,args)=>{calls.push(sql);if(sql.includes('set_config'))return{rows:[]};if(sql.includes('store_memberships'))return{rows:member?[{}]:[]};return{rows:[r]};}})};
 const auth={auth:{getUser:async()=>({data:{user:{id:'30000000-0000-4000-8000-000000000001',is_anonymous:false}}})}};
 return {calls,api:createObservedSupplementService(db,auth,review,{now:()=>now,dailyAdmission:true})};
}
function live(r){return {...r,profile:r.body.source.profile,edition:review.pin.edition,anchor:'2024-11-01',currency:'GBP',timezone:'Europe/London',current_generation:'1600',current_through:'2026-12-04',prefix_event_count:String(97851+r.body.days.slice(32).reduce((n,d)=>n+d.sourceEventCount,0)),has_corrections:false,has_invalidations:false,opening_matches:true};}
test('failed new-day refresh retains only old bounded coverage; no reader writes or full history body retrieval',async()=>{
 const r=live({...row(),body:base.body,body_hash:base.bodyHash,source_generation:'1320',through_day:'2026-12-02',admitted_days:[]}),h=service(r);
 const scope={storeId:review.pin.storeId,currency:'GBP',from:'2026-12-01',to:'2026-12-02'};
 assert.equal((await h.api.read(scope,'Bearer t')).state,'supported');assert.equal((await h.api.read({...scope,to:'2026-12-03'},'Bearer t')).state,'unavailable');
 assert.ok(h.calls.every(s=>!/^\s*(INSERT|UPDATE|DELETE|CREATE|ALTER|GRANT)/.test(s)));assert.ok(h.calls.some(s=>s.includes('max(source_generation)')));
});
test('new admitted range remains member limited and no malformed latest fallback occurs',async()=>{
 const scope={storeId:review.pin.storeId,currency:'GBP',from:'2026-12-01',to:'2026-12-03'};
 assert.equal((await service(live(row())).api.read(scope,'Bearer t')).state,'supported');
 const nonmember=service(live(row()),{member:false});await assert.rejects(nonmember.api.read(scope,'Bearer t'),/membership/);assert.equal(nonmember.calls.some(s=>s.includes('snapshots')),false);
 for(const change of [r=>r.body_hash='0'.repeat(64),r=>r.has_corrections=true,r=>r.has_invalidations=true,r=>r.opening_matches=false,r=>r.prefix_event_count='97851',r=>r.protections_intact=false]){const r=live(row());change(r);assert.equal((await service(r).api.read(scope,'Bearer t')).state,'unavailable');}
 assert.equal((await service(live(row())).api.read({...scope,storeId:'d7500000-0000-4000-8000-000000000004'},'Bearer t')).state,'unavailable');
});
