/** Independent real-role protocol in a disposable Unix-socket-only PostgreSQL.
 * No live connection discovery, credentials, providers, schedule or deployment. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdir,mkdtemp,readFile,rm} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {createHistoryRehearsal,importHistory,HISTORY_TABLES} from './history-rehearsal.mjs';
import {brandDisposableDailyClient,prepareDailySources,createDisposableDailyWriter,initialiseDisposableDailyFixture} from './daily-writer.mjs';
import {RESERVED_SYNTHETIC_IDENTITY as identity} from './staging-payload.mjs';
import {profitEvidenceDigest as digest} from '../financial-v1/profit-evidence-reader.mjs';
import {capabilityDigest} from './daily-capability-preflight.mjs';
import {preparePreparedCatalogQuery,validatePreparedDailyPreflight} from './daily-prepared-preflight.mjs';
import {statisticsDigest} from './daily-statistics-compatibility.mjs';
import {buildDailyPreparedInstall} from './daily-prepared-install.mjs';
const {Client}=createRequire(new URL('../../artifacts/api-server/package.json',import.meta.url))('pg');
const bin=process.env.NIGHT_SCOUT_TEST_POSTGRES_BIN;
const preparedRoot=new URL('../../deployments/synthetic-daily/prepared-source/experiments/synthetic-company/',import.meta.url);
const other='10000000-0000-4000-8000-000000000098',day='2024-11-30',before='2024-11-29',asOf='2024-12-01',clock=()=>new Date(asOf+'T02:00:00.000Z');

test('actual daily baseline remains compatible with the isolated prepared refresh role',{skip:!bin,timeout:180000},async t=>{
 assert.equal(bin,'/private/tmp/night-scout-postgres-17.12/package/native/bin','Only the reviewed local binary is accepted');
 await mkdir('/tmp/night-scout',{recursive:true,mode:0o700});
 const dir=await mkdtemp('/tmp/night-scout/prepared-feed-'),clients=[];let started=false,h;
 const run=(file,args)=>execFileSync(file,args,{stdio:'pipe',timeout:30000});
 try{
  run(bin+'/initdb',['-D',dir+'/data','-U','prepared_feed_operator','--auth-local=trust','--auth-host=reject','--no-locale','-E','UTF8']);
  run(bin+'/pg_ctl',['-D',dir+'/data','-l',dir+'/postgres.log','-o',`-c listen_addresses='' -k ${dir} -p 55493 -c max_connections=20 -c shared_buffers=16MB -c fsync=off`,'-w','start']);started=true;
  const connect=async(user='prepared_feed_operator')=>{const c=new Client({host:dir,port:55493,user,database:'postgres',connectionTimeoutMillis:3000,statement_timeout:30000});await c.connect();clients.push(c);return c;};
  const operator=await connect();brandDisposableDailyClient(operator,{kind:'new-disposable-unix-cluster',host:dir});
  await operator.query("CREATE ROLE anon;CREATE ROLE authenticated;CREATE ROLE service_role;CREATE ROLE night_scout_review_service NOLOGIN;CREATE SCHEMA auth;CREATE TABLE auth.users(id uuid PRIMARY KEY);CREATE TABLE public.stores(id uuid PRIMARY KEY,currency_code text,timezone text);ALTER TABLE public.stores ENABLE ROW LEVEL SECURITY;CREATE TABLE public.store_memberships(user_id uuid,store_id uuid);CREATE TABLE public.disposable_fixture_receipts(store_id uuid PRIMARY KEY,fixture_hash text NOT NULL);CREATE SCHEMA finance_v1;CREATE TABLE finance_v1.original_january(body jsonb);INSERT INTO finance_v1.original_january VALUES('{\"protected\":\"original January\"}')");
  await operator.query("INSERT INTO public.stores VALUES($1,'GBP','Europe/London'),($2,'GBP','Europe/London')",[identity.storeId,other]);
  for(const name of ['history-schema.sql','history-correction-schema.sql'])await operator.query(await readFile(new URL('./'+name,import.meta.url),'utf8'));
  // Recreate the already established trusted reporting seam BEFORE installation,
  // so no fixture-wide grant can accidentally supply the new prepared SELECTs.
  await operator.query("GRANT USAGE ON SCHEMA finance_history_v2 TO night_scout_review_service;GRANT SELECT ON ALL TABLES IN SCHEMA finance_history_v2 TO night_scout_review_service;GRANT SELECT ON public.store_memberships,public.stores TO night_scout_review_service;CREATE POLICY fixture_reporter_store_read ON public.stores FOR SELECT TO night_scout_review_service USING(EXISTS(SELECT 1 FROM public.store_memberships m WHERE m.store_id=stores.id AND m.user_id=nullif(current_setting('night_scout.profit_user_id',true),'')::uuid))");
  for(const name of ['contracts','events','orders','refunds','lines','returns','coverage','seals','runs','correction_proposals','correction_overlays','correction_versions','correction_selections','version_heads','correction_receipts'])await operator.query(`CREATE POLICY fixture_existing_reporter_member_read ON finance_history_v2.${name} FOR SELECT TO night_scout_review_service USING(EXISTS(SELECT 1 FROM public.store_memberships m WHERE m.store_id=${name}.store_id AND m.user_id=nullif(current_setting('night_scout.profit_user_id',true),'')::uuid))`);
  await operator.query("CREATE POLICY fixture_existing_reporter_member_read ON finance_history_v2.invalidations FOR SELECT TO night_scout_review_service USING(snapshot_id IN(SELECT snapshot_id FROM finance_history_v2.seals));CREATE POLICY fixture_existing_reporter_member_read ON finance_history_v2.correction_reviews FOR SELECT TO night_scout_review_service USING(proposal_id IN(SELECT proposal_id FROM finance_history_v2.correction_proposals))");
  await operator.query(await readFile(new URL('supplemental-schema.sql',preparedRoot),'utf8'));
  h=await createHistoryRehearsal({withLoadedJanuary:false,now:clock});await importHistory(h,{from:'2024-11-01',asOf:day});
  const snapshot={};for(const name of HISTORY_TABLES)snapshot[name]=(await h.db.query(`SELECT to_jsonb(t) row FROM finance_history_v2.${name} t`)).rows.map(r=>r.row);
  await h.db.close();h=null;await initialiseDisposableDailyFixture(operator,snapshot);
  await operator.query("INSERT INTO finance_history_v2.orders VALUES($1,'unrelated-retained-order','2024-11-01','{\"unrelated\":true}','unchanged')",[other]);
  await operator.query('INSERT INTO public.store_memberships VALUES($1,$2)',['10000000-0000-4000-8000-000000000077',other]);
  // Produce exact reviewed day material through the existing independent JS
  // writer, then roll it back before installing the real SQL capability.
  const plan=prepareDailySources({asOf,day}),query=operator.query.bind(operator);let material;
  operator.query=(sql,...args)=>sql==='COMMIT'?Promise.resolve({rows:[]}):query(sql,...args);
  try{
   await createDisposableDailyWriter(operator,{now:()=>new Date(asOf+'T00:00:00.000Z')}).append(plan,{expectedThrough:before});
   const validationSets={};for(const name of ['events','orders','refunds','lines','returns'])validationSets[name]=(await query(`SELECT jsonb_build_object('rowCount',count(*),'sha256',encode(sha256(convert_to(COALESCE(jsonb_agg(to_jsonb(t) ORDER BY source_id),'[]'::jsonb)::text,'UTF8')),'hex')) proof FROM finance_history_v2.${name} t WHERE store_id=$1 AND event_date<=$2`,[identity.storeId,day])).rows[0].proof;
   material={validationSets,contract:'reviewed-synthetic-daily-material-v1',storeId:identity.storeId,day,expectedThrough:before,edition:'synthetic-history-v2-2026-11',profile:'uk-gifts-v2',anchor:'2024-11-01',sourceHash:plan.hash,sources:plan.mapped,coverage:(await query('SELECT to_jsonb(t) row FROM finance_history_v2.coverage t WHERE date_to=$1',[day])).rows.map(r=>r.row),seals:(await query('SELECT to_jsonb(t) row FROM finance_history_v2.seals t WHERE date_to=$1',[day])).rows.map(r=>r.row),run:(await query('SELECT to_jsonb(t) row FROM finance_history_v2.runs t WHERE date_from=$1 AND date_to=$1',[day])).rows[0].row};
  }finally{operator.query=query;await query('ROLLBACK');}
  const stock=await readFile(new URL('./daily-capability.sql',import.meta.url),'utf8');await operator.query(stock);
  await operator.query('CREATE ROLE daily_existing_login LOGIN NOINHERIT NOSUPERUSER NOBYPASSRLS NOCREATEROLE NOCREATEDB;GRANT daily_capability_invoker TO daily_existing_login WITH ADMIN FALSE, INHERIT FALSE, SET TRUE');
  const contract={...snapshot.contracts[0]};delete contract.through_day;
  await operator.query('INSERT INTO finance_daily_v1.programme(singleton,store_id,contract_base,initial_through,ceiling,protected_seals) VALUES(true,$1,$2,$3,$4,$5)',[identity.storeId,JSON.stringify(contract),before,day,JSON.stringify(snapshot.seals)]);
  await operator.query("INSERT INTO finance_daily_v1.reviewed_days VALUES($1,$2,encode(sha256(convert_to($2::jsonb::text,'UTF8')),'hex'),'independent disposable reviewed month end')",[day,JSON.stringify(material)]);
  const functionsBefore=(await operator.query("SELECT proname,pg_get_functiondef(p.oid) definition FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='finance_daily_v1' ORDER BY proname")).rows;
  const installation=await buildDailyPreparedInstall();
  await t.test('one locked installer transaction rolls every table, role, trigger and grant back on a late failure',async()=>{
   assert.equal(installation.contract,'atomic-daily-prepared-install-v1');assert.equal(installation.sql.split('\n').filter(l=>l==='BEGIN;').length,1);assert.equal(installation.sql.split('\n').filter(l=>l==='COMMIT;').length,1);
   assert.match(installation.sql,/LOCK TABLE .*finance_history_v2\.events.*finance_review_supplement_v1\.snapshots IN SHARE ROW EXCLUSIVE MODE/);
   const financial=async()=>{const rows={};for(const table of HISTORY_TABLES)rows[table]=(await operator.query(`SELECT to_jsonb(t) row FROM finance_history_v2.${table} t ORDER BY to_jsonb(t)::text`)).rows;return digest(rows);};
   const preserved=await financial();
   const failLate=installation.sql.replace(/\nCOMMIT;\n$/,'\nSELECT 1/0; -- disposable late-failure injection only\nCOMMIT;\n');assert.notEqual(failLate,installation.sql);
   await assert.rejects(operator.query(failLate),/division by zero/);await operator.query('ROLLBACK');
   assert.equal((await operator.query("SELECT to_regclass('finance_history_v2.source_generations') value")).rows[0].value,null);
   assert.equal((await operator.query("SELECT to_regclass('finance_history_v2.prepared_months') value")).rows[0].value,null);
   assert.equal((await operator.query("SELECT to_regclass('finance_history_v2.prepared_sets') value")).rows[0].value,null);
   assert.equal((await operator.query("SELECT count(*)::int n FROM pg_roles WHERE rolname='daily_prepared_refresh'")).rows[0].n,0);
   assert.equal((await operator.query("SELECT count(*)::int n FROM pg_trigger WHERE tgname LIKE 'prepared_generation_%'")).rows[0].n,0);
   assert.equal((await operator.query("SELECT count(*)::int n FROM pg_auth_members a JOIN pg_roles m ON m.oid=a.member WHERE m.rolname='daily_existing_login'")).rows[0].n,1);
   assert.equal(await financial(),preserved);
   await operator.query(installation.sql);
  });
  await operator.query('INSERT INTO finance_history_v2.source_generations VALUES($1,1)',[other]);
  assert.deepEqual((await operator.query("SELECT proname,pg_get_functiondef(p.oid) definition FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='finance_daily_v1' ORDER BY proname")).rows,functionsBefore,'Existing append functions stay byte-for-byte unchanged');
  const ordinarySql=await readFile(new URL('./daily-capability-preflight.sql',import.meta.url),'utf8');
  const expected={callerRole:'daily_capability_invoker',ownerRole:'daily_capability_owner',schemaOwner:'daily_capability_reviewer',preparedRefresh:{role:'daily_prepared_refresh',catalogHash:'0'.repeat(64),reviewAccepted:true}};
  const inspect=async()=>{
   const q=await preparePreparedCatalogQuery(ordinarySql,expected);await operator.query('BEGIN READ ONLY');
   try{await operator.query('SET LOCAL search_path=pg_catalog');const row=(await operator.query(q.sql,q.values)).rows[0];await operator.query('COMMIT');return row;}catch(e){await operator.query('ROLLBACK');throw e;}
  };
  // Independently reviewed disposable installation supplies golden pins only for
  // this fictional test. Never copy a live observed catalogue into approval pins.
  const pinned=await inspect(),protection=t=>capabilityDigest(JSON.stringify({policies:t.policies,triggers:t.triggers,rls:t.rls,forceRls:t.forceRls,columns:t.columns,constraints:t.constraints}));
  Object.assign(expected,{memberships:pinned.preflight.memberships,functionHashes:Object.fromEntries(pinned.preflight.functions.map(f=>[f.name,capabilityDigest(f.definition)])),tableProtectionHashes:Object.fromEntries(pinned.preflight.tables.filter(t=>t.schema==='finance_history_v2').map(t=>[t.name,protection(t)])),planProtectionHashes:Object.fromEntries(pinned.preflight.tables.filter(t=>t.schema==='finance_daily_v1').map(t=>[t.name,protection(t)])),canonicalValidationAccepted:true,restrictedCallerTestsAccepted:true,protectedFingerprintsAccepted:true});
  expected.preparedRefresh.catalogHash=statisticsDigest(pinned.prepared_preflight);
  await t.test('actual catalogue admits the exact amendment and rejects new source authority or membership',async()=>{
   const check=row=>validatePreparedDailyPreflight(row.preflight,expected,row.statistics_preflight,row.prepared_preflight);
   assert.deepEqual(check(await inspect()),{state:'catalog-ready-for-separate-approval',activationAllowed:false,findings:[]});
   await operator.query('GRANT INSERT ON finance_history_v2.orders TO daily_prepared_refresh');assert.equal(check(await inspect()).state,'blocked');await operator.query('REVOKE INSERT ON finance_history_v2.orders FROM daily_prepared_refresh');
   await operator.query('CREATE ROLE extra_prepared_member LOGIN NOINHERIT NOSUPERUSER NOBYPASSRLS NOCREATEROLE NOCREATEDB;GRANT daily_prepared_refresh TO extra_prepared_member WITH ADMIN FALSE, INHERIT FALSE, SET TRUE');assert.equal(check(await inspect()).state,'blocked');await operator.query('REVOKE daily_prepared_refresh FROM extra_prepared_member;DROP ROLE extra_prepared_member');
   assert.equal(check(await inspect()).state,'catalog-ready-for-separate-approval');
  });
  let runtime=await connect('daily_existing_login');await runtime.query('SET ROLE daily_capability_invoker');
  const append=()=>runtime.query('SELECT finance_daily_v1.append_completed_day($1::date,$2::date) result',[before,day]);
  const gen=async()=>(await operator.query('SELECT generation::text value FROM finance_history_v2.source_generations WHERE store_id=$1',[identity.storeId])).rows[0].value;
  await t.test('disabled programme and restricted login keep their prior boundaries',async()=>{
   const g=await gen();await assert.rejects(append(),/disabled/);assert.equal(await gen(),g);
   assert.equal((await operator.query("SELECT has_table_privilege('daily_capability_owner','public.store_memberships','SELECT') value")).rows[0].value,false,'Source owner needs no public membership read');
   assert.equal((await operator.query("SELECT has_table_privilege('daily_prepared_refresh','public.store_memberships','SELECT') value")).rows[0].value,false,'Refresher needs no public membership read');
   for(const sql of ['SET ROLE daily_capability_owner','SET ROLE night_scout_review_service','CREATE ROLE unexpected','SELECT * FROM finance_v1.original_january','SELECT * FROM finance_history_v2.events'])await assert.rejects(runtime.query(sql),/permission denied|must have/);
  });
  await operator.query('UPDATE finance_daily_v1.programme SET enabled=true');
  // Only this new local database substitutes the clock; shipped SQL is untouched.
  await operator.query(`CREATE OR REPLACE FUNCTION pg_catalog.clock_timestamp() RETURNS timestamptz LANGUAGE sql VOLATILE AS $$SELECT '${asOf}T02:00:00Z'::timestamptz$$`);
  await runtime.end();runtime=await connect('daily_existing_login');await runtime.query('SET ROLE daily_capability_invoker');
  await t.test('the existing day append updates source and generation atomically, replay adds nothing',async()=>{
   const g=await gen();await runtime.query('BEGIN');await append();await runtime.query('ROLLBACK');assert.equal(await gen(),g);
   assert.equal((await operator.query('SELECT through_day::text value FROM finance_history_v2.contracts WHERE store_id=$1',[identity.storeId])).rows[0].value,before);
   const first=(await append()).rows[0].result;assert.equal(first.state,'committed-reconciled');assert.equal(first.replay,false);assert.ok(BigInt(await gen())>BigInt(g));
   const after=await gen(),second=(await append()).rows[0].result;assert.equal(second.replay,true);assert.equal(second.inserted,0);assert.equal(await gen(),after);
  });
  const original=digest((await operator.query('SELECT * FROM finance_v1.original_january')).rows);
  await t.test('existing login can set only the scoped refresh capability and cannot write source or cross company',async()=>{
   await runtime.query('SET ROLE daily_prepared_refresh');
   for(const sql of ["INSERT INTO finance_history_v2.events(store_id,source_id,event_date,kind,order_ref,dependency_only,body,row_hash) VALUES('d7500000-0000-4000-8000-000000000009','bad','2024-11-30','bad',NULL,false,'{}','bad')",'DELETE FROM finance_history_v2.events',"UPDATE finance_history_v2.contracts SET through_day='2028-01-01'",'SELECT * FROM finance_daily_v1.reviewed_days','SELECT * FROM finance_v1.original_january','SELECT * FROM public.store_memberships','SET ROLE daily_capability_owner','CREATE ROLE unexpected'])await assert.rejects(runtime.query(sql),/permission denied|must have/);
   assert.equal((await runtime.query('SELECT id FROM public.stores')).rows.length,1);assert.equal((await runtime.query('SELECT id FROM public.stores')).rows[0].id,identity.storeId);
   assert.equal((await runtime.query('SELECT * FROM finance_history_v2.orders WHERE store_id=$1',[other])).rows.length,0);
   assert.equal((await operator.query('SELECT count(*)::int n FROM finance_history_v2.orders WHERE store_id=$1',[other])).rows[0].n,1,'Denied other-company row actually exists');
   await runtime.query("SELECT set_config('night_scout.profit_user_id',$1,false)",['10000000-0000-4000-8000-000000000077']);
   assert.equal((await runtime.query('SELECT * FROM finance_history_v2.orders WHERE store_id=$1',[other])).rows.length,0,'Spoofed reporting user cannot broaden source scope');
   assert.equal((await runtime.query('SELECT * FROM finance_history_v2.source_generations WHERE store_id=$1',[other])).rows.length,0,'Spoofed reporting user cannot broaden prepared scope');
   assert.equal((await runtime.query('SELECT id FROM public.stores WHERE id=$1',[other])).rows.length,0);
   await runtime.query("SELECT set_config('night_scout.profit_user_id','',false)");
  });
  const scope={storeId:identity.storeId,profile:'uk-gifts-v2',edition:'synthetic-history-v2-2026-11',anchor:'2024-11-01',currency:'GBP',timezone:'Europe/London'};
  const materialSha=(await operator.query("SELECT encode(sha256(convert_to($1::jsonb::text,'UTF8')),'hex') value",[JSON.stringify(material)])).rows[0].value;
  const binding={purpose:'night-scout-synthetic-daily-operator-v1',syntheticOnly:true,scope,connection:{host:dir,port:55493,database:'postgres',user:'daily_existing_login',password:'',ssl:false},initialThrough:before,ceiling:day,appendApproved:true,expected,programme:{purpose:'night-scout-synthetic-daily-programme-v1',scope,initialThrough:before,ceiling:day,days:[{day,expectedThrough:before,materialSha256:materialSha,reviewRef:'independent disposable reviewed month end'}]}};
  await t.test('separate initial publication works outside the daily window with exact source pins and no financial changes',async()=>{
   const {initializePreparedReporting}=await import('./daily-prepared-refresh.mjs');
   const sourceFingerprint=async()=>{const rows={};for(const table of HISTORY_TABLES)rows[table]=(await operator.query(`SELECT to_jsonb(t) row FROM finance_history_v2.${table} t ORDER BY to_jsonb(t)::text`)).rows;rows.receipts=(await operator.query('SELECT to_jsonb(t) row FROM finance_daily_v1.publication_receipts t ORDER BY day')).rows;return digest(rows);};
   const unchanged=await sourceFingerprint(),initial=structuredClone(binding);initial.appendApproved=false;initial.expected.preparedRefresh.initialPublication={sourceGeneration:await gen(),throughDay:day};
   await operator.query(`CREATE OR REPLACE FUNCTION pg_catalog.clock_timestamp() RETURNS timestamptz LANGUAGE sql VOLATILE AS $$SELECT '${asOf}T01:00:00Z'::timestamptz$$`);
   const wrongGeneration=structuredClone(initial);wrongGeneration.expected.preparedRefresh.initialPublication.sourceGeneration=String(BigInt(await gen())+1n);await assert.rejects(initializePreparedReporting({binding:wrongGeneration}),e=>e.operatorErrorClass==='prepared-refresh-refused'&&e.preparedPublicationAttempted===false);
   const wrongThrough=structuredClone(initial);wrongThrough.expected.preparedRefresh.initialPublication.throughDay=before;await assert.rejects(initializePreparedReporting({binding:wrongThrough}),e=>e.operatorErrorClass==='prepared-refresh-refused'&&e.preparedPublicationAttempted===false);
   assert.equal((await operator.query('SELECT count(*)::int n FROM finance_history_v2.prepared_sets')).rows[0].n,0);
   const result=await initializePreparedReporting({binding:initial});assert.equal(result.state,'prepared-initialization-confirmed');assert.equal(result.months,1);assert.equal(result.financialAppendAttempted,false);assert.equal(result.sourceGeneration,initial.expected.preparedRefresh.initialPublication.sourceGeneration);
   assert.equal(await sourceFingerprint(),unchanged);await assert.rejects(initializePreparedReporting({binding:initial}),e=>e.operatorErrorClass==='prepared-refresh-refused'&&e.preparedPublicationAttempted===false,'An already published generation cannot silently repeat the initial purpose');
   await operator.query(`CREATE OR REPLACE FUNCTION pg_catalog.clock_timestamp() RETURNS timestamptz LANGUAGE sql VOLATILE AS $$SELECT '${asOf}T02:00:00Z'::timestamptz$$`);
  });
  await t.test('the actual after-receipt wrapper verifies catalogue, source closure and role before one canonical refresh',async()=>{
   const {refreshAfterDailyReceipt}=await import('./daily-prepared-refresh.mjs');
   const sourceBefore=(await operator.query('SELECT count(*)::int n FROM finance_history_v2.events')).rows[0].n;
   const result=await refreshAfterDailyReceipt({binding,receipt:{mode:'append',state:'already-recorded-inspect',day,mutationAttempted:false}});
   assert.equal(result.state,'prepared-refresh-confirmed');assert.equal(result.months,1);assert.equal(result.financialAppendRepeated,false);assert.equal(result.publication,'unchanged');
   assert.equal((await operator.query('SELECT count(*)::int n FROM finance_history_v2.events')).rows[0].n,sourceBefore);
  });
  await t.test('actual canonical refresh publishes through the restricted role and preserves exact monthly facts',async()=>{
   const {refreshPreparedReporting}=await import(new URL('prepared-reporting-refresh.mjs',preparedRoot));
   const {readHistoryInTransaction}=await import(new URL('history-reader.mjs',preparedRoot));
   const {readPreparedFinancialMonthInTransaction}=await import(new URL('prepared-financial-reader.mjs',preparedRoot));
   const db={transaction:async fn=>{await runtime.query('BEGIN');try{const out=await fn({exec:(...args)=>runtime.query(...args),query:(...args)=>runtime.query(...args)});await runtime.query('COMMIT');return out;}catch(e){await runtime.query('ROLLBACK');throw e;}}};
   const scope={storeId:identity.storeId,currency:'GBP'},monthly={...scope,from:'2024-11-01',to:day},version=(await runtime.query('SELECT snapshot_id FROM finance_history_v2.seals WHERE store_id=$1',[identity.storeId])).rows[0].snapshot_id,options={now:clock,selection:{edition:'synthetic-history-v2-2026-11',versionId:version}};
   const canonical=await db.transaction(tx=>readHistoryInTransaction(tx,monthly,options));assert.equal(canonical.state,'supported');
   const published=await refreshPreparedReporting(db,scope,{now:clock});assert.equal(published.state,'unchanged');assert.equal(published.months,1);
   const prepared=await db.transaction(tx=>readPreparedFinancialMonthInTransaction(tx,monthly,options));assert.equal(prepared.state,'supported');assert.deepEqual(prepared,canonical);
   assert.equal((await refreshPreparedReporting(db,scope,{now:clock})).state,'unchanged');
   assert.equal(digest((await operator.query('SELECT * FROM finance_v1.original_january')).rows),original);
  });
  await t.test('existing reporting role reads prepared facts only for its fresh member identity and has no write/browser grants',async()=>{
   const member='10000000-0000-4000-8000-000000000081',denied='10000000-0000-4000-8000-000000000082';
   await operator.query('INSERT INTO public.store_memberships VALUES($1,$2)',[member,identity.storeId]);
   await operator.query('CREATE ROLE prepared_reporter_login LOGIN NOINHERIT NOSUPERUSER NOBYPASSRLS NOCREATEROLE NOCREATEDB;GRANT night_scout_review_service TO prepared_reporter_login WITH ADMIN FALSE,INHERIT FALSE,SET TRUE');
   const reporter=await connect('prepared_reporter_login');await reporter.query('SET ROLE night_scout_review_service');
   const {readPreparedFinancialMonthInTransaction}=await import(new URL('prepared-financial-reader.mjs',preparedRoot));
   const version=(await operator.query('SELECT snapshot_id FROM finance_history_v2.seals WHERE store_id=$1',[identity.storeId])).rows[0].snapshot_id;
   const scope={storeId:identity.storeId,currency:'GBP',from:'2024-11-01',to:day},options={now:clock,selection:{edition:'synthetic-history-v2-2026-11',versionId:version}};
   await reporter.query("SELECT set_config('night_scout.profit_user_id',$1,false)",[member]);
   await reporter.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
   const financial=await readPreparedFinancialMonthInTransaction({query:(...args)=>reporter.query(...args)},scope,options);await reporter.query('COMMIT');assert.equal(financial.state,'supported','The actual prepared SQL joins execute as the existing restricted reporting role');
   for(const table of ['source_generations','prepared_months','prepared_sets']){
    assert.equal((await reporter.query(`SELECT count(*)::int n FROM finance_history_v2.${table}`)).rows[0].n,1,'Member sees only its existing synthetic records');
    assert.equal((await operator.query('SELECT has_table_privilege($1,$2,\'SELECT\') value',['night_scout_review_service','finance_history_v2.'+table])).rows[0].value,true);
    for(const browserRole of ['anon','authenticated'])assert.equal((await operator.query('SELECT has_table_privilege($1,$2,\'SELECT\') value',[browserRole,'finance_history_v2.'+table])).rows[0].value,false,'No direct browser table grant');
    await assert.rejects(reporter.query(`DELETE FROM finance_history_v2.${table}`),/permission denied/);
   }
   await assert.rejects(reporter.query("UPDATE finance_history_v2.contracts SET through_day='2028-01-01'"),/permission denied/);
   await reporter.query("SELECT set_config('night_scout.profit_user_id',$1,false)",[denied]);
   for(const table of ['source_generations','prepared_months','prepared_sets'])assert.equal((await reporter.query(`SELECT count(*)::int n FROM finance_history_v2.${table}`)).rows[0].n,0,'A fresh nonmember sees no prepared records');
   await reporter.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');const blocked=await readPreparedFinancialMonthInTransaction({query:(...args)=>reporter.query(...args)},scope,options);await reporter.query('COMMIT');assert.equal(blocked.state,'unavailable');
  });
 }finally{if(h)await h.db.close();for(const c of clients.reverse())await c.end().catch(()=>{});if(started)run(bin+'/pg_ctl',['-D',dir+'/data','-m','immediate','-w','stop']);await rm(dir,{recursive:true,force:true});}
});
