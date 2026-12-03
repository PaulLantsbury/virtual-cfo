/** Offline finite SQL proposal renderer. No database or environment access. */
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const sha=s=>createHash('sha256').update(s).digest('hex');
const quoted=s=>"'"+s.replaceAll("'","''")+"'";
export async function buildObservedDailyAdmissionInstall(material){
 if(material?.days?.length!==17||material.days.some((d,i)=>d.day!==`2026-12-${String(i+3).padStart(2,'0')}`||d.row?.date!==d.day||!Array.isArray(d.eventPairs)))throw Error('Exact finite December3–19 commitments required');
 let sql=await readFile(new URL('./observed-daily-admission.sql',import.meta.url),'utf8');
 const rows=material.days.map(d=>`(${quoted(d.day)}::date,${quoted(JSON.stringify({row:d.row,eventPairs:d.eventPairs}))}::jsonb)`).join(',\n');
 sql=sql.replace('-- FINITE_MATERIAL_UPDATE',`UPDATE finance_daily_v1.reviewed_days d SET observed_day=v.body FROM (VALUES ${rows}) v(day,body) WHERE d.day=v.day;`);
 const guard=sql.match(/AS \$guard\$([\s\S]*?)\$guard\$/)[1];
 const functions={
 'finance_history_v2.reject_change()':"BEGIN RAISE EXCEPTION 'History v2 evidence is append-only'; END",
 'finance_daily_v1.guard_reviewed_material()':"BEGIN RAISE EXCEPTION 'Reviewed day material is immutable';END",
 'finance_observed_supplement_v1.reject_change()':"BEGIN RAISE EXCEPTION 'Observed synthetic sidecar is immutable';END",
 'finance_observed_supplement_v1.guard_prefix_insert()':guard,
 };
 const checks=Object.entries(functions).map(([name,body])=>`AND EXISTS(SELECT 1 FROM pg_proc WHERE oid=${quoted(name)}::regprocedure AND encode(sha256(convert_to(regexp_replace(prosrc,'\\s+','','g'),'UTF8')),'hex')=${quoted(sha(body.replace(/\s+/g,'')))})`).join('\n');
 sql=sql.replace('-- PROTECTION_FUNCTION_HASHES',checks);
 return Object.freeze({contract:'finite-observed-admission-install-v1',sql,sha256:sha(sql),remoteApplied:false});
}
