/** Offline bounded SQL proposal only. Never connects, installs, grants or runs. */
import {validateDailyObservedSupplement} from './daily-observed-supplement.mjs';
import {profitEvidenceDigest as digest} from '../financial-v1/profit-evidence-reader.mjs';
import {createHash} from 'node:crypto';
import {historyToday} from './history-context.mjs';
const ensure=(ok,m)=>{if(!ok)throw Error(m);};
const sha=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const literal=v=>"E'"+String(v).replaceAll('\\','\\\\').replaceAll("'","''")+"'";
/** Existing opening-cash summary is bound by exact separately captured metadata.
 * No execution helper is exported. A stale source must be reviewed again. */
export function prepareDailyObservedPublication(plan,manifest,{expiresAt,now=new Date()}={}){
 const b=plan?.body,pin=manifest?.pin,opening=manifest?.openingCashSnapshot;
 ensure(plan?.state==='prepared-only'&&validateDailyObservedSupplement(b,pin,{now})&&sha(manifest.bodyHash)&&manifest.bodyHash===plan.bodyHash&&digest(b)===plan.bodyHash,'Exact reviewed complete observed body required');
 ensure(manifest.from===b.scope.from&&manifest.to===b.scope.to&&manifest.observedAt===b.observedAt&&manifest.days===b.days.length&&uuid(opening?.snapshotId)&&sha(opening.bodyHash),'Exact scope and opening-cash review metadata required');
 ensure(Number.isSafeInteger(manifest.prefixEventCount)&&manifest.prefixEventCount>0&&manifest.prefixEventCount>=b.days.reduce((n,d)=>n+d.sourceEventCount,0),'Positive reviewed anchored event-prefix count required');
 ensure(typeof expiresAt==='string'&&new Date(expiresAt).toISOString()===expiresAt&&+new Date(expiresAt)>+now&&+new Date(expiresAt)<=+now+86400000,'Finite reviewed publication expiry required');
 ensure(Array.isArray(plan.sourceProof?.days)&&plan.sourceProof.days.length===b.days.length,'Exact source-day proofs required');
 const sqlData=JSON.stringify([b,plan.sourceProof.days]);
 ensure(!sqlData.includes('$observed_baseline$')&&!sqlData.includes('$observed_postflight$'),'Reserved SQL delimiter in reviewed data');
 for(let i=0;i<b.days.length;i++){const proof=plan.sourceProof.days[i],row=b.days[i];ensure(proof.date===row.date&&proof.eventPairs.length===row.sourceEventCount&&digest(proof.eventPairs)===row.sourceEventHash&&new Set(proof.eventPairs.map(p=>p[0])).size===proof.eventPairs.length&&proof.eventPairs.every(p=>Array.isArray(p)&&p.length===2&&typeof p[0]==='string'&&sha(p[1])),'Daily source commitment differs');}
 const body=literal(JSON.stringify(b))+'::jsonb',source=literal(JSON.stringify(plan.sourceProof.days))+'::jsonb',store=literal(pin.storeId)+'::uuid';
 const sql=`-- PREPARED ONLY. Owner approval required; no financial/source writes or feed actions.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='45s';
SET LOCAL idle_in_transaction_session_timeout='15s';
SELECT pg_advisory_xact_lock(hashtextextended('history-v2:${pin.storeId}',0));
DO $observed_baseline$ BEGIN
 IF clock_timestamp()>=${literal(expiresAt)}::timestamptz OR (clock_timestamp() AT TIME ZONE 'Europe/London')::date<>DATE '${historyToday(now)}' THEN RAISE EXCEPTION 'Observed publication approval expired';END IF;
 IF NOT EXISTS(SELECT 1 FROM finance_history_v2.contracts c JOIN finance_history_v2.source_generations g USING(store_id) WHERE c.store_id=${store} AND c.profile='uk-gifts-v2' AND c.edition=${literal(pin.edition)} AND c.date_from=DATE '2024-11-01' AND c.through_day=${literal(pin.throughDay)}::date AND c.currency='GBP' AND c.timezone='Europe/London' AND g.generation=${literal(pin.sourceGeneration)}::bigint) THEN RAISE EXCEPTION 'Observed source generation or horizon changed';END IF;
 IF NOT EXISTS(SELECT 1 FROM finance_review_supplement_v1.snapshots s WHERE s.snapshot_id=${literal(opening.snapshotId)}::uuid AND s.store_id=${store} AND s.kind='cash' AND s.date_from=DATE '2026-10-01' AND s.date_to=DATE '2026-10-31' AND NOT s.invalidated AND s.body_hash=${literal(opening.bodyHash)} AND (s.body->'payload'->'evidence'->'accounts'->0->>'closing')::bigint=${b.source.openingBankPence}) THEN RAISE EXCEPTION 'Reviewed opening cash source changed';END IF;
 IF EXISTS(SELECT 1 FROM finance_history_v2.correction_versions WHERE store_id=${store}) THEN RAISE EXCEPTION 'Financial correction requires separate observed source review';END IF;
 IF EXISTS(SELECT 1 FROM finance_history_v2.invalidations i JOIN finance_history_v2.seals s ON s.snapshot_id=i.snapshot_id WHERE s.store_id=${store}) THEN RAISE EXCEPTION 'Financial invalidation requires separate observed source review';END IF;
 IF (SELECT count(*) FROM finance_history_v2.events e WHERE e.store_id=${store} AND e.event_date>=DATE '2024-11-01' AND e.event_date<=${literal(pin.throughDay)}::date)<>${manifest.prefixEventCount} THEN RAISE EXCEPTION 'Reviewed anchored event prefix changed';END IF;
 IF EXISTS(WITH expected_days AS(SELECT * FROM jsonb_to_recordset(${source}) AS d(date date,"eventPairs" jsonb)) SELECT 1 FROM expected_days d WHERE (SELECT count(*) FROM finance_history_v2.events e WHERE e.store_id=${store} AND e.event_date=d.date)<>jsonb_array_length(d."eventPairs") OR EXISTS(SELECT 1 FROM jsonb_array_elements(d."eventPairs") p WHERE NOT EXISTS(SELECT 1 FROM finance_history_v2.events e WHERE e.store_id=${store} AND e.event_date=d.date AND e.source_id=p->>0 AND e.row_hash=p->>1 AND e.body->>'id'=e.source_id AND e.body->>'date'=d.date::text AND NOT e.dependency_only))) THEN RAISE EXCEPTION 'Reviewed daily source changed';END IF;
 IF EXISTS(SELECT 1 FROM finance_observed_supplement_v1.snapshots s WHERE s.store_id=${store} AND s.source_generation=${literal(pin.sourceGeneration)}::bigint AND (s.through_day<>${literal(pin.throughDay)}::date OR s.body_hash<>${literal(plan.bodyHash)} OR s.body<>${body} OR s.observed_at<>${literal(b.observedAt)}::timestamptz)) THEN RAISE EXCEPTION 'Observed publication conflict';END IF;
END $observed_baseline$;
INSERT INTO finance_observed_supplement_v1.snapshots(store_id,source_generation,through_day,body,body_hash,observed_at)
 VALUES(${store},${literal(pin.sourceGeneration)}::bigint,${literal(pin.throughDay)}::date,${body},${literal(plan.bodyHash)},${literal(b.observedAt)}::timestamptz) ON CONFLICT DO NOTHING;
DO $observed_postflight$ BEGIN IF NOT EXISTS(SELECT 1 FROM finance_observed_supplement_v1.snapshots WHERE store_id=${store} AND source_generation=${literal(pin.sourceGeneration)}::bigint AND through_day=${literal(pin.throughDay)}::date AND body_hash=${literal(plan.bodyHash)} AND body=${body} AND observed_at=${literal(b.observedAt)}::timestamptz) THEN RAISE EXCEPTION 'Exact observed publication missing';END IF;END $observed_postflight$;
COMMIT;
`;
 ensure(Buffer.byteLength(sql)<1800000,'Observed proposal exceeds single-call review bound');
 return Object.freeze({state:'prepared-only',remoteApplied:false,contract:'observed-publication-proposal-v1',bodyHash:plan.bodyHash,sourceGeneration:pin.sourceGeneration,throughDay:pin.throughDay,prefixEventCount:manifest.prefixEventCount,expiresAt,sql,sqlHash:createHash('sha256').update(sql).digest('hex'),bytes:Buffer.byteLength(sql)});
}
