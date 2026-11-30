/** New disposable PGlite database only. No remote URL/client is accepted. */
import test from 'node:test';import assert from 'node:assert/strict';import {PGlite} from '@electric-sql/pglite';
import {prepareDailyObservedSupplement} from './daily-observed-supplement.mjs';import {prepareDailyObservedPublication} from './daily-observed-publication.mjs';
import {RESERVED_SYNTHETIC_IDENTITY as identity} from './staging-payload.mjs';import {HISTORY_EDITION} from './history-context.mjs';
import {profitEvidenceDigest as digest} from '../financial-v1/profit-evidence-reader.mjs';
const now=new Date(),pin={storeId:identity.storeId,edition:HISTORY_EDITION,sourceGeneration:'1',throughDay:'2026-11-29'},plan=prepareDailyObservedSupplement({pin,observedAt:now.toISOString()},{now});
const openingCashSnapshot={snapshotId:'1063fdcb-0174-410d-82ad-e44378ecefba',bodyHash:'404c2f65899a7bf812398e81d4e8748e1ee37b4a0139b9631086d9e277e106d9'};
const manifest={pin,bodyHash:plan.bodyHash,observedAt:plan.body.observedAt,from:plan.body.scope.from,to:plan.body.scope.to,days:29,openingCashSnapshot,prefixEventCount:plan.sourceProof.days.reduce((n,d)=>n+d.eventPairs.length,0)};
const expiresAt=new Date(+now+3600000).toISOString();
const proposal=()=>prepareDailyObservedPublication(plan,manifest,{now,expiresAt});
async function fresh(){const db=await PGlite.create();try{await db.exec(`CREATE SCHEMA finance_history_v2;CREATE SCHEMA finance_review_supplement_v1;CREATE SCHEMA finance_observed_supplement_v1;
 CREATE TABLE finance_history_v2.contracts(store_id uuid,profile text,edition text,date_from date,through_day date,currency text,timezone text);
 CREATE TABLE finance_history_v2.source_generations(store_id uuid,generation bigint);
 CREATE TABLE finance_history_v2.events(store_id uuid,source_id text,event_date date,row_hash text,body jsonb,dependency_only boolean);
 CREATE TABLE finance_history_v2.correction_versions(store_id uuid);
 CREATE TABLE finance_history_v2.seals(snapshot_id uuid,store_id uuid);
 CREATE TABLE finance_history_v2.invalidations(snapshot_id uuid);
 CREATE TABLE finance_review_supplement_v1.snapshots(snapshot_id uuid,store_id uuid,kind text,date_from date,date_to date,invalidated boolean,body_hash text,body jsonb);
 CREATE TABLE finance_observed_supplement_v1.snapshots(store_id uuid,source_generation bigint,through_day date,body jsonb,body_hash text,observed_at timestamptz,PRIMARY KEY(store_id,source_generation));`);
 await db.query("INSERT INTO finance_history_v2.contracts VALUES($1,'uk-gifts-v2',$2,'2024-11-01','2026-11-29','GBP','Europe/London')",[pin.storeId,pin.edition]);await db.query('INSERT INTO finance_history_v2.source_generations VALUES($1,1)',[pin.storeId]);
 await db.query("INSERT INTO finance_review_supplement_v1.snapshots VALUES($1,$2,'cash','2026-10-01','2026-10-31',false,$3,$4::jsonb)",[openingCashSnapshot.snapshotId,pin.storeId,openingCashSnapshot.bodyHash,JSON.stringify({payload:{evidence:{accounts:[{closing:30163259}]}}})]);
 const rows=plan.sourceProof.days.flatMap(d=>d.eventPairs.map(([id,hash])=>({id,hash,date:d.date})));await db.query(`INSERT INTO finance_history_v2.events SELECT $1::uuid,id,date::date,hash,jsonb_build_object('id',id,'date',date),false FROM jsonb_to_recordset($2::jsonb) AS r(id text,hash text,date text)`,[pin.storeId,JSON.stringify(rows)]);return db;}catch(e){await db.close();throw e;}}
async function apply(db,sql){try{return await db.exec(sql);}catch(e){await db.exec('ROLLBACK');throw e;}}
test('finite publication inserts one reviewed body and exact replay preserves it',async()=>{const db=await fresh();try{const p=proposal();assert.equal(p.remoteApplied,false);assert.doesNotMatch(p.sql,/INSERT INTO (public|finance_history_v2)/);await apply(db,p.sql);const before=(await db.query('SELECT body_hash,body FROM finance_observed_supplement_v1.snapshots')).rows;assert.equal(before.length,1);assert.equal(before[0].body_hash,plan.bodyHash);await apply(db,p.sql);assert.deepEqual((await db.query('SELECT body_hash,body FROM finance_observed_supplement_v1.snapshots')).rows,before);}finally{await db.close();}});
test('generation drift, source corruption, opening cash change, correction and conflict refuse without insertion',async()=>{for(const change of ["UPDATE finance_history_v2.source_generations SET generation=2","UPDATE finance_history_v2.events SET row_hash=repeat('f',64) WHERE source_id=(SELECT source_id FROM finance_history_v2.events LIMIT 1)","UPDATE finance_review_supplement_v1.snapshots SET body_hash=repeat('f',64)",`INSERT INTO finance_history_v2.correction_versions VALUES('${pin.storeId}')`,`INSERT INTO finance_observed_supplement_v1.snapshots VALUES('${pin.storeId}',1,'2026-11-29','{}',repeat('f',64),now())`]){const db=await fresh();try{await db.exec(change);const before=(await db.query('SELECT * FROM finance_observed_supplement_v1.snapshots')).rows;await assert.rejects(apply(db,proposal().sql));assert.deepEqual((await db.query('SELECT * FROM finance_observed_supplement_v1.snapshots')).rows,before);}finally{await db.close();}}});
test('proposal cannot alter a reviewed body, day proof, opening metadata or expiry',()=>{
 const changed=structuredClone(plan);changed.body.days[0].cash.closingBankPence++;assert.throws(()=>prepareDailyObservedPublication(changed,manifest,{now,expiresAt}));const proof=structuredClone(plan);proof.sourceProof.days[0].eventPairs[0][1]='f'.repeat(64);assert.throws(()=>prepareDailyObservedPublication(proof,manifest,{now,expiresAt}));assert.throws(()=>prepareDailyObservedPublication(plan,{...manifest,openingCashSnapshot:{}},{now,expiresAt}));assert.throws(()=>prepareDailyObservedPublication(plan,manifest,{now,expiresAt:new Date(+now+86400001).toISOString()}));
});
test('SQL function delimiters cannot escape even an independently rehashed structural payload',()=>{
 const changed=structuredClone(plan);changed.body.limitations[0]='$observed_baseline$; SELECT 1; --';changed.bodyHash=digest(changed.body);
 assert.throws(()=>prepareDailyObservedPublication(changed,{...manifest,bodyHash:changed.bodyHash},{now,expiresAt}),/Reserved SQL delimiter/);
});
test('an older dated event or any company seal invalidation refuses the accepted anchored prefix',async()=>{
 for(const sql of [`INSERT INTO finance_history_v2.events VALUES('${pin.storeId}','unreviewed-old-date','2025-01-01',repeat('a',64),'{"id":"unreviewed-old-date","date":"2025-01-01"}',false)`,`INSERT INTO finance_history_v2.seals VALUES('10000000-0000-4000-8000-000000000001','${pin.storeId}');INSERT INTO finance_history_v2.invalidations VALUES('10000000-0000-4000-8000-000000000001')`]){const db=await fresh();try{await db.exec(sql);await assert.rejects(apply(db,proposal().sql),/prefix changed|invalidation/);assert.equal((await db.query('SELECT count(*)::int n FROM finance_observed_supplement_v1.snapshots')).rows[0].n,0);}finally{await db.close();}}
 for(const count of [undefined,0,-1,1.5,'97092'])assert.throws(()=>prepareDailyObservedPublication(plan,{...manifest,prefixEventCount:count},{now,expiresAt}),/prefix count/);
});
