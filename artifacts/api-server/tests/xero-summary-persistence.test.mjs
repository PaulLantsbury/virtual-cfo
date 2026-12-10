import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {PGlite} from '@electric-sql/pglite';
import {createXeroSummaryPersistence} from '../src/lib/xero-summary-persistence.ts';
const owner='10000000-0000-4000-8000-000000000001',member='10000000-0000-4000-8000-000000000002',outsider='10000000-0000-4000-8000-000000000003';
const store='20000000-0000-4000-8000-000000000001',conn='30000000-0000-4000-8000-000000000001',tenant='tenant-fixture';
const leaves=['total_revenue','cogs','fulfilment_costs','performance_marketing','salaries','other_overheads','depreciation_amortisation','interest','tax'];
const schema=await readFile(new URL('../../../db-migrations/proposals/xero-summary-mapping-durable-2026-12-10.sql',import.meta.url),'utf8');
async function login(db,id,role='authenticated'){await db.exec('RESET ROLE; SET ROLE fixture_installer');await db.query("SELECT set_config('request.jwt.claim.sub',$1,false)",[id]);await db.exec('SET ROLE '+role);}
async function call(db,name,args){const n=Object.keys(args).length;return (await db.query('SELECT public.'+name+'('+Array.from({length:n},(_,i)=>'$'+(i+1)).join(',')+') AS result',Object.values(args))).rows[0].result;}
async function seed(db){
await db.exec("CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA auth; CREATE SCHEMA xero_v1; CREATE TABLE auth.users(id uuid PRIMARY KEY); CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$; GRANT USAGE ON SCHEMA auth,xero_v1 TO authenticated; CREATE TABLE public.stores(id uuid PRIMARY KEY,is_active boolean NOT NULL); CREATE TABLE public.store_memberships(user_id uuid,store_id uuid,PRIMARY KEY(user_id,store_id)); CREATE TABLE xero_v1.connections(id uuid PRIMARY KEY,store_id uuid NOT NULL,tenant_id text NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),retired_at timestamptz); CREATE TABLE xero_v1.account_directories(connection_id uuid,retrieved_at timestamptz,account_id text,account_name text,account_type text,account_status text,PRIMARY KEY(connection_id,retrieved_at,account_id)); CREATE TABLE xero_v1.mapping_versions(id uuid PRIMARY KEY,connection_id uuid,version integer,confirmed_by uuid,UNIQUE(connection_id,version));");
for(const id of [owner,member,outsider])await db.query('INSERT INTO auth.users VALUES($1)',[id]);
await db.query('INSERT INTO public.stores VALUES($1,true)',[store]);for(const id of [owner,member])await db.query('INSERT INTO public.store_memberships VALUES($1,$2)',[id,store]);
await db.query('INSERT INTO xero_v1.connections(id,store_id,tenant_id) VALUES($1,$2,$3)',[conn,store,tenant]);
await db.query("INSERT INTO xero_v1.mapping_versions VALUES('40000000-0000-4000-8000-000000000001',$1,1,$2)",[conn,owner]);
for(const [id,type,status] of [['sale','REVENUE','ACTIVE'],['sale2','SALES','ACTIVE'],['cost','DIRECTCOSTS','ACTIVE'],['bank','BANK','ACTIVE'],['old','EXPENSE','ARCHIVED']])await db.query("INSERT INTO xero_v1.account_directories VALUES($1,'2026-12-10T12:00:00.123456Z',$2,$2,$3,$4)",[conn,id,type,status]);
// Installer/function owner models actual hosted postgres: owner, not superuser.
await db.exec('CREATE ROLE fixture_installer NOSUPERUSER CREATEROLE BYPASSRLS; GRANT authenticated,anon TO fixture_installer; GRANT USAGE,CREATE ON SCHEMA public TO fixture_installer; ALTER SCHEMA xero_v1 OWNER TO fixture_installer; ALTER SCHEMA auth OWNER TO fixture_installer;');
for(const table of ['auth.users','public.stores','public.store_memberships','xero_v1.connections','xero_v1.account_directories','xero_v1.mapping_versions']) await db.exec('ALTER TABLE '+table+' OWNER TO fixture_installer; ALTER TABLE '+table+' ENABLE ROW LEVEL SECURITY;');
await db.exec('SET ROLE fixture_installer');
await db.exec(schema);
await login(db,owner);await assert.rejects(call(db,'xero_summary_mapping_confirm',{p_store_id:store,p_connection_id:conn,p_effective_from:'2026-12-01',p_mapping:{}}),/access unavailable/);await db.exec('RESET ROLE; SET ROLE fixture_installer');
await db.exec("CREATE OR REPLACE FUNCTION xero_v1._summary_scope() RETURNS TABLE(store_id uuid,connection_id uuid,owner_id uuid) LANGUAGE sql SET search_path=pg_catalog AS $$ SELECT '"+store+"'::uuid,'"+conn+"'::uuid,'"+owner+"'::uuid $$");
}
async function receipt(db,stamp='2026-12-10T12:00:00.123456Z'){
await db.query("INSERT INTO xero_v1.summary_directory_receipts(connection_id,retrieved_at,tenant_id,source_snapshot_id,snapshot_digest,account_count,complete,account_codes,reviewed_by) SELECT $1,$2,$3,'fixture-capture',encode(sha256(convert_to(jsonb_agg(jsonb_build_object('id',account_id,'name',account_name,'type',account_type,'status',account_status) ORDER BY account_id)::text,'UTF8')),'hex'),count(*)::integer,true,'{\"sale\":\"200\",\"sale2\":\"201\",\"cost\":\"300\"}'::jsonb,$4 FROM xero_v1.account_directories WHERE connection_id=$1 AND retrieved_at=$2",[conn,stamp,tenant,owner]);
}
const command=(d,date='2026-12-01')=>({storeId:store,connectionId:conn,effectiveFrom:date,mapping:{directoryRevision:d.revision,previousVersionId:d.previousVersionId,summary:{effectiveFrom:date,lines:leaves.map(line=>({line,disposition:['total_revenue','cogs'].includes(line)?'mapped':'not_applicable',accountIds:line==='total_revenue'?['sale','sale2']:line==='cogs'?['cost']:[]}))}}});
test('durable SQL confirmation, authorization, guards, immutable history and reopen',async()=>{
const dir=await mkdtemp(join(tmpdir(),'xero-summary-storage-'));let db=await PGlite.create(dir);
try{
await seed(db);await login(db,owner);const api=createXeroSummaryPersistence((n,a)=>call(db,n,a));
await assert.rejects(api.directory(store,conn),/directory review/);
await db.exec('RESET ROLE; SET ROLE fixture_installer');await receipt(db);await login(db,owner);
// Unsupported P&L type must fail review even with a matching complete receipt.
await db.exec('RESET ROLE; SET ROLE fixture_installer');
await db.exec("BEGIN; UPDATE xero_v1.account_directories SET account_type='OTHERINCOME' WHERE account_id='sale';");
await login(db,owner);await assert.rejects(api.directory(store,conn),/directory review/);await db.exec('ROLLBACK');await login(db,owner);
const d=await api.directory(store,null);assert.equal(d.connectionId,conn);assert.equal(d.accounts[0].code,undefined);assert.equal(d.retrievedAt,'2026-12-10T12:00:00.123456Z');
await login(db,outsider);await assert.rejects(api.directory(store,conn),/access unavailable/);
await login(db,member);assert.equal((await api.directory(store,conn)).accounts.length,5);await assert.rejects(api.confirm(command(d)),/access unavailable/);
await login(db,owner);await assert.rejects(api.directory('20000000-0000-4000-8000-000000000099',conn),/access unavailable/);
const variants=[
 c=>c.mapping.summary.lines[0].accountIds.push('sale'),
 c=>c.mapping.summary.lines[0].accountIds.push('bank'),
 c=>c.mapping.summary.lines[1].accountIds.push('old'),
 c=>c.mapping.summary.lines[1].accountIds.push('unknown'),
 c=>c.mapping.summary.lines[0].accountIds.splice(1,1),
 c=>c.mapping.summary.lines[0].accountIds.splice(0,2,'cost'),
 c=>c.mapping.summary.lines[0].disposition=null,
 c=>c.mapping.summary.lines[0].line=null,
 c=>c.mapping.directoryRevision='stale',
 c=>c.mapping.previousVersionId='40000000-0000-4000-8000-000000000001',
 c=>c.mapping.summary.effectiveFrom='2026-11-01',
 c=>c.mapping.extra=true,
];
for(const mutate of variants){const c=command(d);mutate(c);await assert.rejects(api.confirm(c));}
assert.deepEqual(await api.history(store,conn),[]);
const first=await api.confirm(command(d));assert.equal(first.readiness.available,true);assert.equal(first.mapping.summary.lines[0].accountIds.length,2);
await assert.rejects(api.confirm(command(d)),/mapping changed/);
const current=await api.directory(store,conn);await assert.rejects(api.confirm(command(current,'2026-12-01')),/mapping changed/);
const simultaneous=await Promise.allSettled([api.confirm(command(current,'2027-01-01')),api.confirm(command(current,'2027-01-01'))]);
assert.equal(simultaneous.filter(x=>x.status==='fulfilled').length,1);assert.equal(simultaneous.filter(x=>x.status==='rejected').length,1);
assert.equal((await api.history(store,conn)).length,2);
await assert.rejects(db.exec('INSERT INTO xero_v1.summary_mapping_audit VALUES(NULL,NULL,NULL,NULL)'),/permission denied/);
await assert.rejects(db.exec('SELECT * FROM xero_v1.summary_directory_receipts'),/permission denied/);
await db.exec('RESET ROLE; SET ROLE fixture_installer');
assert.equal((await db.query('SELECT count(*)::integer n FROM xero_v1.summary_mapping_audit')).rows[0].n,2);
assert.equal((await db.query('SELECT count(*)::integer n FROM xero_v1.mapping_versions')).rows[0].n,1);
await assert.rejects(db.exec('UPDATE xero_v1.summary_mapping_versions SET effective_from=effective_from'),/Immutable/);
await assert.rejects(db.exec('DELETE FROM xero_v1.summary_mapping_audit'),/Immutable/);
// Failure during audit append must roll back version in the same RPC statement.
await db.exec("CREATE FUNCTION xero_v1.test_fail_audit() RETURNS trigger LANGUAGE plpgsql AS $$BEGIN RAISE EXCEPTION 'fixture audit failure';END$$;CREATE TRIGGER test_audit BEFORE INSERT ON xero_v1.summary_mapping_audit FOR EACH ROW EXECUTE FUNCTION xero_v1.test_fail_audit();");
await login(db,owner);await assert.rejects(api.confirm(command(await api.directory(store,conn),'2027-02-01')),/fixture audit failure/);assert.equal((await api.history(store,conn)).length,2);
await db.exec('RESET ROLE; SET ROLE fixture_installer');await db.exec('DROP TRIGGER test_audit ON xero_v1.summary_mapping_audit');
await db.close();db=await PGlite.create(dir);await login(db,owner);
const reopened=createXeroSummaryPersistence((n,a)=>call(db,n,a));const history=await reopened.history(store,conn);assert.equal(history.length,2);assert.equal(history[0].mappingVersionId,first.mappingVersionId);
// Tenant drift or source mutation invalidates the accepted directory receipt.
await db.exec('RESET ROLE; SET ROLE fixture_installer');await db.query("UPDATE xero_v1.connections SET tenant_id='different' WHERE id=$1",[conn]);await login(db,owner);await assert.rejects(reopened.directory(store,conn),/directory review/);
await db.exec('RESET ROLE; SET ROLE fixture_installer');await db.query('UPDATE xero_v1.connections SET tenant_id=$1 WHERE id=$2',[tenant,conn]);await db.query("UPDATE xero_v1.account_directories SET account_status='ARCHIVED' WHERE account_id='sale'");await login(db,owner);await assert.rejects(reopened.confirm(command(d)),/directory review/);
await login(db,owner,'anon');await assert.rejects(call(db,'xero_summary_mapping_directory',{p_store_id:store,p_connection_id:conn}),/permission denied/);
}finally{await db.close();await rm(dir,{recursive:true,force:true});}
});
