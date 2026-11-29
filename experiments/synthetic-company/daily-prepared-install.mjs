/** Offline exact-source installer builder only. No database connection or apply.
 * One transaction installs generation guards and their required writer capability. */
import {readFile} from 'node:fs/promises';import {createHash} from 'node:crypto';
export const PREPARED_INSTALL_PINS=Object.freeze({core:'9431f9a0f4307d4f608b43a388335c8d11b669b024ae3e9ae707015f75f24d42',capability:'7ecfc28188e0d5c0c73523d558ea3de74693a5e7d9c60b447781dba71f55ced6'});
const digest=s=>createHash('sha256').update(s).digest('hex');
const sourceTables=['contracts','events','orders','refunds','lines','returns','coverage','seals','runs','invalidations','correction_proposals','correction_reviews','correction_overlays','correction_versions','correction_selections','correction_receipts','version_heads'];
const functions=['finance_daily_v1.append_completed_day(date,date)','finance_daily_v1.inspect_daily_receipt(date)','finance_daily_v1.validate_reviewed_day(date,jsonb)','finance_history_v2.reject_change()','finance_history_v2.guard_contract()'];
/** Remove only the known first/last top-level transaction lines after verifying
 * every source byte against reviewed pins. PL/pgSQL BEGIN text stays untouched. */
export function reviewedTransactionBody(sql,pin){
 if(digest(sql)!==pin)throw Error('Reviewed installer source hash differs');
 const lines=sql.trimEnd().split('\n'),first=lines.findIndex(l=>l.trim()&&!l.trim().startsWith('--'));
 if(first<0||lines[first]!=='BEGIN;'||lines.at(-1)!=='COMMIT;'||lines.slice(first+1,-1).some(l=>l==='COMMIT;'||l==='ROLLBACK;'))throw Error('Exact outer transaction boundaries required');
 return lines.slice(first+1,-1).join('\n');
}
function fingerprints(save){return `DO $source_integrity$ DECLARE name text; actual text; expected text; guard jsonb:=${save?"'{}'::jsonb":"current_setting('night_scout.prepared_install_guard',true)::jsonb"}; BEGIN
 FOREACH name IN ARRAY ARRAY[${sourceTables.map(n=>"'"+n+"'").join(',')}] LOOP
  EXECUTE format('SELECT encode(sha256(convert_to(COALESCE(string_agg(fp, '''' ORDER BY fp),''''),''UTF8'')),''hex'') FROM (SELECT encode(sha256(convert_to(to_jsonb(t)::text,''UTF8'')),''hex'') fp FROM finance_history_v2.%I t) source_hashes',name) INTO actual;
  ${save?"guard:=guard||jsonb_build_object('table:'||name,actual);":"expected:=guard->>('table:'||name); IF expected IS NULL OR actual<>expected THEN RAISE EXCEPTION 'Existing financial source changed during prepared installation'; END IF;"}
 END LOOP;
 FOREACH name IN ARRAY ARRAY[${functions.map(n=>"'"+n+"'").join(',')}] LOOP
  SELECT encode(sha256(convert_to(pg_get_functiondef(name::regprocedure),'UTF8')),'hex') INTO actual;
  ${save?"guard:=guard||jsonb_build_object('function:'||name,actual);":"expected:=guard->>('function:'||name); IF expected IS NULL OR actual<>expected THEN RAISE EXCEPTION 'Existing financial capability definition changed'; END IF;"}
 END LOOP;
 ${save?"PERFORM set_config('night_scout.prepared_install_guard',guard::text,true);":''}
END $source_integrity$;`;}
export async function buildDailyPreparedInstall(){
 const core=await readFile(new URL('../../deployments/synthetic-daily/prepared-source/experiments/synthetic-company/prepared-reporting-schema.sql',import.meta.url),'utf8'),cap=await readFile(new URL('./daily-prepared-capability.sql',import.meta.url),'utf8');
 const body=reviewedTransactionBody(core,PREPARED_INSTALL_PINS.core),capability=reviewedTransactionBody(cap,PREPARED_INSTALL_PINS.capability);
 const locks=sourceTables.map(n=>'finance_history_v2.'+n).concat(['finance_review_supplement_v1.snapshots']);
 return {contract:'atomic-daily-prepared-install-v1',pins:PREPARED_INSTALL_PINS,sql:`-- EXACT REVIEWED STAGING PROPOSAL. One transaction; no retries or financial append.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='120s';
SELECT pg_advisory_xact_lock(hashtextextended('synthetic-reviewed-daily-programme',0));
SELECT pg_advisory_xact_lock(hashtextextended('history-v2:d7500000-0000-4000-8000-000000000009',0));
LOCK TABLE ${locks.join(',')} IN SHARE ROW EXCLUSIVE MODE;
DO $isolated_scope$ BEGIN
 IF (SELECT count(*) FROM finance_history_v2.contracts)<>1 OR NOT EXISTS(SELECT 1 FROM finance_history_v2.contracts WHERE store_id='d7500000-0000-4000-8000-000000000009'::uuid) OR (SELECT count(*) FROM finance_daily_v1.programme)<>1 OR NOT EXISTS(SELECT 1 FROM finance_daily_v1.programme WHERE store_id='d7500000-0000-4000-8000-000000000009'::uuid) THEN RAISE EXCEPTION 'One isolated synthetic company and programme required'; END IF;
END $isolated_scope$;
${fingerprints(true)}
${body}
${capability}
${fingerprints(false)}
COMMIT;
`};
}
