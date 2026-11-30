import test from 'node:test';import assert from 'node:assert/strict';
const base=new URL('../../',import.meta.url);
const {createObservedSupplementService,validObservedScope}=await import(new URL('experiments/synthetic-company/observed-supplement-reader.mjs',base));
const {prepareDailyObservedSupplement}=await import(new URL('experiments/synthetic-company/daily-observed-supplement.mjs',base));
const {profitEvidenceDigest:digest}=await import(new URL('experiments/financial-v1/profit-evidence-reader.mjs',base));
const now=new Date('2026-11-30T11:30:00.000Z'),pin={storeId:'d7500000-0000-4000-8000-000000000009',edition:'synthetic-history-v2-2026-11',sourceGeneration:'1',throughDay:'2026-11-29'},scope={storeId:pin.storeId,currency:'GBP',from:'2026-11-23',to:'2026-11-29'};
const plan=prepareDailyObservedSupplement({pin,observedAt:now.toISOString()},{now});
function fixture({member=true,validAuth=true,change=()=>{},rowsCount=1}={}){
 const calls=[],tokens=[];let row={body:structuredClone(plan.body),body_hash:plan.bodyHash,source_generation:'1',through_day:pin.throughDay,profile:plan.body.source.profile,edition:pin.edition,anchor:'2024-11-01',currency:'GBP',timezone:'Europe/London',current_generation:'1',current_through:pin.throughDay,prefix_event_count:'97092',has_corrections:false,has_invalidations:false,opening_matches:true};change(row);
 const tx={exec:async sql=>{calls.push({sql});},query:async(sql,args)=>{calls.push({sql,args:structuredClone(args)});if(sql.includes('set_config'))return{rows:[{}]};if(sql.includes('store_memberships'))return{rows:member?[{store_id:scope.storeId}]:[]};if(sql.includes('snapshots'))return{rows:Array.from({length:rowsCount},()=>row)};throw Error('unexpected SQL');}};
 const db={transaction:async fn=>fn(tx)};const auth={auth:{getUser:async token=>{tokens.push(token);return validAuth?{data:{user:{id:'30000000-0000-4000-8000-000000000001',is_anonymous:false}}}:{error:Error('private secret'),data:{user:null}};}}};
 const review={pin:structuredClone(pin),bodyHash:plan.bodyHash,prefixEventCount:97092,openingCashSnapshot:{snapshotId:'1063fdcb-0174-410d-82ad-e44378ecefba',bodyHash:'404c2f65899a7bf812398e81d4e8748e1ee37b4a0139b9631086d9e277e106d9'}};return{service:createObservedSupplementService(db,auth,review,{now:()=>now}),calls,tokens,row,review,db,auth};
}
test('member-authorized exact current whole-body evidence returns aggregate without identity witnesses or writes',async()=>{
 const h=fixture(),v=await h.service.read(scope,'Bearer token');assert.equal(v.state,'supported');assert.equal(v.cash.closingBankPence,36970327);assert.equal(v.cash.operatingCashPence,2419940);assert.equal(JSON.stringify(v).includes('synthetic-customer:'),false);assert.equal(JSON.stringify(v).includes('identityWitnesses'),false);assert.deepEqual(h.tokens,['token']);
 assert.equal(h.calls[0].sql,'SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');assert.match(h.calls[1].sql,/set_config/);assert.match(h.calls[2].sql,/store_memberships/);assert.match(h.calls[3].sql,/snapshots/);assert.ok(h.calls.every(c=>!/^\s*(INSERT|UPDATE|DELETE|GRANT|CREATE|ALTER)/.test(c.sql)));
});
test('authentication and membership failures never read private snapshot',async()=>{
 for(const options of [{validAuth:false},{member:false}]){const h=fixture(options);await assert.rejects(h.service.read(scope,'Bearer token'),/sign-in|membership/);assert.equal(h.calls.some(c=>c.sql.includes('snapshots')),false);}
 const h=fixture();await assert.rejects(h.service.read(scope,''),/sign-in/);assert.equal(h.calls.length,0);
});
test('every authoritative dimension and missing/duplicate rows withholds',async()=>{
 for(const change of [r=>r.current_generation='0',r=>r.source_generation='2',r=>r.current_through='2026-11-28',r=>r.through_day='2026-11-28',r=>r.edition='other',r=>r.profile='other',r=>r.anchor='2025-01-01',r=>r.currency='USD',r=>r.timezone='UTC',r=>r.body_hash='a'.repeat(64),r=>r.body.days[0].customers.paidFirstCustomers++]){const h=fixture({change});assert.equal((await h.service.read(scope,'Bearer token')).state,'unavailable');}
 for(const rowsCount of [0,2])assert.equal((await fixture({rowsCount}).service.read(scope,'Bearer token')).state,'unavailable');
});
test('rehashed altered derived values still fail exact reviewed body authority',async()=>{
 const h=fixture({change:r=>{for(const d of r.body.days){d.cash.openingBankPence+=100;d.cash.closingBankPence+=100;}r.body.source.openingBankPence+=100;r.body_hash=digest(r.body);}});assert.equal((await h.service.read(scope,'Bearer token')).state,'unavailable');
});
test('wrong company and uncovered dates do not fall back to October or another scope',async()=>{
 const h=fixture();for(const s of [{...scope,storeId:'d7500000-0000-4000-8000-000000000004'},{...scope,from:'2026-10-31'},{...scope,to:'2026-11-30'}])assert.equal((await h.service.read(s,'Bearer token')).state,'unavailable');
 assert.equal(validObservedScope({...scope,currency:'USD'}),false);assert.equal(validObservedScope({...scope,to:'2026-02-30'}),false);assert.equal(validObservedScope({...scope,kind:'cash'}),false);
});
test('service owns reviewedmanifest and request scope across asynchronous authentication',async()=>{
 const h=fixture();h.review.bodyHash='a'.repeat(64);h.review.pin.sourceGeneration='99';assert.equal((await h.service.read(scope,'Bearer token')).state,'supported');
 let release;const pending=new Promise(resolve=>{release=resolve;});const auth={auth:{getUser:async()=>{await pending;return{data:{user:{id:'30000000-0000-4000-8000-000000000001',is_anonymous:false}}};}}};
 const svc=createObservedSupplementService(h.db,auth,{pin,bodyHash:plan.bodyHash,prefixEventCount:97092,openingCashSnapshot:{snapshotId:'1063fdcb-0174-410d-82ad-e44378ecefba',bodyHash:'404c2f65899a7bf812398e81d4e8748e1ee37b4a0139b9631086d9e277e106d9'}},{now:()=>now}),callerScope={...scope},read=svc.read(callerScope,'Bearer token');callerScope.storeId='d7500000-0000-4000-8000-000000000004';callerScope.from='2026-10-01';release();assert.equal((await read).state,'supported');
 assert.equal(validObservedScope({...scope,storeId:'------------------------------------'}),false);
});

test('later append preserves only accepted unchanged historical prefix; changes to old evidence still withhold',async()=>{
 const advanced=fixture({change:r=>{r.current_generation='9';r.current_through='2026-11-30';}});const v=await advanced.service.read(scope,'Bearer token');assert.equal(v.state,'supported');assert.equal(v.source.throughDay,'2026-11-29');assert.equal(v.observedAt,now.toISOString());assert.equal((await advanced.service.read({...scope,to:'2026-11-30'},'Bearer token')).state,'unavailable');
 for(const change of [r=>r.prefix_event_count='97093',r=>r.prefix_event_count='97091',r=>r.has_corrections=true,r=>r.has_invalidations=true,r=>r.opening_matches=false,r=>r.current_through='2026-12-20'])assert.equal((await fixture({change}).service.read(scope,'Bearer token')).state,'unavailable');
});
