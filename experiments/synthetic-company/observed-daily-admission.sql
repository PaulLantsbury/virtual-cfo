-- PREPARED ONLY. Render with buildObservedDailyAdmissionInstall; never run this template.
-- One-time finite extension of existing reviewed_days; original financial material stays byte-identical.
BEGIN;
SET LOCAL search_path=pg_catalog;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';
LOCK TABLE finance_daily_v1.reviewed_days,finance_daily_v1.programme,finance_observed_supplement_v1.snapshots,finance_history_v2.events,finance_history_v2.contracts,finance_history_v2.source_generations,finance_history_v2.prepared_sets IN SHARE ROW EXCLUSIVE MODE;
DO $preflight$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM finance_daily_v1.programme WHERE singleton AND store_id='d7500000-0000-4000-8000-000000000009' AND ceiling=DATE '2026-12-19') OR
 NOT EXISTS(SELECT 1 FROM finance_observed_supplement_v1.snapshots WHERE store_id='d7500000-0000-4000-8000-000000000009' AND source_generation=1320 AND through_day=DATE '2026-12-02' AND body_hash='7ea514bcbe69d198c7400b27e5b2ee59bc44c630491f5175517fbc9ed17d1c72') THEN RAISE EXCEPTION 'Accepted finite programme and baseline required';END IF;
 IF (SELECT count(*) FROM finance_history_v2.events WHERE store_id='d7500000-0000-4000-8000-000000000009' AND event_date BETWEEN DATE '2024-11-01' AND DATE '2026-12-02')<>97851 THEN RAISE EXCEPTION 'Accepted source prefix differs';END IF;
END $preflight$;
CREATE TEMP TABLE observed_financial_before ON COMMIT DROP AS SELECT day,material,material_sha256,review_ref FROM finance_daily_v1.reviewed_days;
ALTER TABLE finance_daily_v1.reviewed_days ADD COLUMN observed_day jsonb;
ALTER TABLE finance_daily_v1.reviewed_days DISABLE TRIGGER reviewed_material_immutable;
-- FINITE_MATERIAL_UPDATE
ALTER TABLE finance_daily_v1.reviewed_days ENABLE TRIGGER reviewed_material_immutable;
ALTER TABLE finance_daily_v1.reviewed_days ADD CONSTRAINT observed_finite_day CHECK(observed_day IS NULL OR (day BETWEEN DATE '2026-12-03' AND DATE '2026-12-19' AND jsonb_typeof(observed_day)='object' AND observed_day ?& ARRAY['row','eventPairs'] AND observed_day-ARRAY['row','eventPairs']='{}'::jsonb AND observed_day->'row'->>'date'=day::text AND jsonb_typeof(observed_day->'eventPairs')='array'));
DO $preservation$ BEGIN
 IF EXISTS((SELECT day,material,material_sha256,review_ref FROM finance_daily_v1.reviewed_days EXCEPT SELECT * FROM observed_financial_before) UNION ALL (SELECT * FROM observed_financial_before EXCEPT SELECT day,material,material_sha256,review_ref FROM finance_daily_v1.reviewed_days)) OR (SELECT count(*) FROM finance_daily_v1.reviewed_days WHERE observed_day IS NOT NULL)<>17 THEN RAISE EXCEPTION 'Financial material changed or finite observation commitments missing';END IF;
END $preservation$;

CREATE FUNCTION finance_observed_supplement_v1.guard_prefix_insert() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $guard$
BEGIN
 IF NEW.store_id='d7500000-0000-4000-8000-000000000009'::uuid AND NEW.event_date<=(SELECT max(through_day) FROM finance_observed_supplement_v1.snapshots WHERE store_id=NEW.store_id) THEN
  IF NOT EXISTS(SELECT 1 FROM finance_history_v2.events e WHERE e.store_id=NEW.store_id AND e.source_id=NEW.source_id AND to_jsonb(e)=to_jsonb(NEW)) THEN RAISE EXCEPTION 'Accepted observed source prefix is immutable';END IF;
 END IF;RETURN NEW;
END $guard$;
ALTER FUNCTION finance_observed_supplement_v1.guard_prefix_insert() OWNER TO daily_capability_owner;
CREATE TRIGGER observed_prefix_insert BEFORE INSERT ON finance_history_v2.events FOR EACH ROW EXECUTE FUNCTION finance_observed_supplement_v1.guard_prefix_insert();

CREATE FUNCTION finance_observed_supplement_v1.protections_intact() RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $protection$
 SELECT (SELECT count(*)=3 AND bool_and(t.tgenabled='O' AND t.tgfoid=CASE t.tgname WHEN 'history_immutable' THEN 'finance_history_v2.reject_change()'::regprocedure WHEN 'observed_prefix_insert' THEN 'finance_observed_supplement_v1.guard_prefix_insert()'::regprocedure ELSE 'finance_daily_v1.guard_reviewed_material()'::regprocedure END) FROM pg_trigger t WHERE NOT t.tgisinternal AND (t.tgrelid,t.tgname) IN(('finance_history_v2.events'::regclass,'history_immutable'),('finance_history_v2.events'::regclass,'observed_prefix_insert'),('finance_daily_v1.reviewed_days'::regclass,'reviewed_material_immutable')))
 AND EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid='finance_observed_supplement_v1.snapshots'::regclass AND tgname='observed_immutable' AND tgenabled='O' AND tgfoid='finance_observed_supplement_v1.reject_change()'::regprocedure)
 AND NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname IN('daily_capability_owner','daily_capability_reviewer','night_scout_review_service') AND (rolcanlogin OR rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb))
 -- PROTECTION_FUNCTION_HASHES
 $protection$;

CREATE FUNCTION finance_observed_supplement_v1.daily_refresh_input() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $input$
DECLARE s finance_observed_supplement_v1.snapshots%ROWTYPE;c finance_history_v2.contracts%ROWTYPE;g bigint;d jsonb;
BEGIN
 IF NOT finance_observed_supplement_v1.protections_intact() THEN RAISE EXCEPTION 'Observed protections differ';END IF;
 SELECT * INTO STRICT s FROM finance_observed_supplement_v1.snapshots WHERE store_id='d7500000-0000-4000-8000-000000000009' ORDER BY source_generation DESC LIMIT 1;
 SELECT * INTO STRICT c FROM finance_history_v2.contracts WHERE store_id=s.store_id;
 SELECT generation INTO STRICT g FROM finance_history_v2.source_generations WHERE store_id=s.store_id;
 IF c.through_day<s.through_day OR c.through_day>DATE '2026-12-19' OR NOT EXISTS(SELECT 1 FROM finance_history_v2.prepared_sets WHERE store_id=s.store_id AND source_generation=g) OR NOT EXISTS(SELECT 1 FROM finance_daily_v1.programme WHERE singleton AND enabled AND store_id=s.store_id AND ceiling=DATE '2026-12-19') THEN RAISE EXCEPTION 'Current prepared finite source required';END IF;
 SELECT COALESCE(jsonb_agg(jsonb_build_object('day',day::text,'row',observed_day->'row','eventPairs',observed_day->'eventPairs') ORDER BY day),'[]'::jsonb) INTO d FROM finance_daily_v1.reviewed_days WHERE day>s.through_day AND day<=c.through_day;
 RETURN jsonb_build_object('previous',jsonb_build_object('body',s.body,'bodyHash',s.body_hash,'sourceGeneration',s.source_generation::text,'throughDay',s.through_day::text),'checkpoint',jsonb_build_object('storeId',s.store_id::text,'edition',c.edition,'sourceGeneration',g::text,'preparedGeneration',g::text,'throughDay',c.through_day::text,'programmeCeiling','2026-12-19','anchorEventCount',97851+(SELECT COALESCE(sum((observed_day->'row'->>'sourceEventCount')::bigint),0) FROM finance_daily_v1.reviewed_days WHERE day>DATE '2026-12-02' AND day<=c.through_day)),'days',d);
END $input$;

-- Single-purpose canonical encoding for the closed observed contract. No public executor.
CREATE FUNCTION finance_observed_supplement_v1.canonical_observed_json(v jsonb) RETURNS text LANGUAGE plpgsql IMMUTABLE STRICT SECURITY INVOKER SET search_path=pg_catalog AS $canonical$
DECLARE result text;
BEGIN
 CASE jsonb_typeof(v)
 WHEN 'object' THEN SELECT '{'||COALESCE(string_agg(to_jsonb(key)::text||':'||finance_observed_supplement_v1.canonical_observed_json(value),',' ORDER BY key COLLATE "C"),'')||'}' INTO result FROM jsonb_each(v);
 WHEN 'array' THEN SELECT '['||COALESCE(string_agg(finance_observed_supplement_v1.canonical_observed_json(value),',' ORDER BY ord),'')||']' INTO result FROM jsonb_array_elements(v) WITH ORDINALITY e(value,ord);
 WHEN 'number' THEN result:=trim_scale((v#>>'{}')::numeric)::text;
 ELSE result:=v::text;
 END CASE;RETURN result;
END $canonical$;
REVOKE ALL ON FUNCTION finance_observed_supplement_v1.canonical_observed_json(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION finance_observed_supplement_v1.canonical_observed_json(jsonb) TO daily_capability_owner;

CREATE FUNCTION finance_observed_supplement_v1.publish_daily(p_body jsonb,p_body_hash text,p_proof jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $publish$
DECLARE s finance_observed_supplement_v1.snapshots%ROWTYPE;c finance_history_v2.contracts%ROWTYPE;g bigint;target date;observed timestamptz;expected jsonb;actual jsonb;d record;previous_count integer;
BEGIN
 IF p_body IS NULL OR p_body_hash IS NULL OR p_proof IS NULL OR jsonb_typeof(p_body) IS DISTINCT FROM 'object' OR jsonb_typeof(p_proof) IS DISTINCT FROM 'object' OR
 NOT p_body ?& ARRAY['contract','scope','source','observedAt','coverage','days','limitations'] OR p_body-ARRAY['contract','scope','source','observedAt','coverage','days','limitations']<>'{}'::jsonb OR
 jsonb_typeof(p_body->'scope') IS DISTINCT FROM 'object' OR jsonb_typeof(p_body->'source') IS DISTINCT FROM 'object' OR jsonb_typeof(p_body->'days') IS DISTINCT FROM 'array' OR jsonb_typeof(p_body->'observedAt') IS DISTINCT FROM 'string' OR
 jsonb_typeof(p_body->'source'->'sourceGeneration') IS DISTINCT FROM 'string' OR jsonb_typeof(p_body->'source'->'throughDay') IS DISTINCT FROM 'string' OR
 NOT (p_body->'source') ?& ARRAY['edition','sourceGeneration','throughDay','profile','anchor','policy','sourceEventManifestHash','openingBankPence'] OR
 (p_body->'source')-ARRAY['edition','sourceGeneration','throughDay','profile','anchor','policy','sourceEventManifestHash','openingBankPence']<>'{}'::jsonb OR
 (p_body->>'observedAt')!~'^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$' OR
 p_body_hash IS DISTINCT FROM encode(sha256(convert_to(finance_observed_supplement_v1.canonical_observed_json(p_body),'UTF8')),'hex') THEN RAISE EXCEPTION 'Exact canonical observed body required';END IF;
 SELECT jsonb_agg(jsonb_build_object('date',r->>'date','eventCount',r->'sourceEventCount','eventHash',r->>'sourceEventHash') ORDER BY ord) INTO expected FROM jsonb_array_elements(p_body->'days') WITH ORDINALITY e(r,ord);
 IF p_body->'source'->>'sourceEventManifestHash' IS DISTINCT FROM encode(sha256(convert_to(finance_observed_supplement_v1.canonical_observed_json(expected),'UTF8')),'hex') THEN RAISE EXCEPTION 'Observed manifest hash differs';END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('synthetic-reviewed-daily-programme',0));
 PERFORM pg_advisory_xact_lock(hashtextextended('history-v2:d7500000-0000-4000-8000-000000000009',0));
 IF NOT finance_observed_supplement_v1.protections_intact() THEN RAISE EXCEPTION 'Observed protections differ';END IF;
 SELECT * INTO STRICT s FROM finance_observed_supplement_v1.snapshots WHERE store_id='d7500000-0000-4000-8000-000000000009' ORDER BY source_generation DESC LIMIT 1;
 SELECT * INTO STRICT c FROM finance_history_v2.contracts WHERE store_id=s.store_id FOR UPDATE;
 SELECT generation INTO STRICT g FROM finance_history_v2.source_generations WHERE store_id=s.store_id FOR UPDATE;
 IF EXISTS(SELECT 1 FROM finance_history_v2.correction_versions WHERE store_id=s.store_id) OR EXISTS(SELECT 1 FROM finance_history_v2.invalidations i JOIN finance_history_v2.seals f USING(snapshot_id) WHERE f.store_id=s.store_id) THEN RAISE EXCEPTION 'Corrected source requires review';END IF;
 target:=(p_body->'scope'->>'to')::date;observed:=(p_body->>'observedAt')::timestamptz;
 IF target IS NULL OR (p_body->'source'->>'throughDay') IS DISTINCT FROM target::text OR observed IS NULL OR NOT isfinite(observed) THEN RAISE EXCEPTION 'Valid completed observation date required';END IF;
 IF jsonb_typeof(p_proof->'previousGeneration') IS DISTINCT FROM 'string' OR jsonb_typeof(p_proof->'previousBodyHash') IS DISTINCT FROM 'string' OR jsonb_typeof(p_proof->'anchorEventCount') IS DISTINCT FROM 'number' OR jsonb_typeof(p_proof->'days') IS DISTINCT FROM 'array' OR p_body_hash!~'^[a-f0-9]{64}$' OR p_proof IS NULL OR jsonb_typeof(p_proof)<>'object' OR NOT p_proof ?& ARRAY['previousGeneration','previousBodyHash','anchorEventCount','days'] OR p_proof-ARRAY['previousGeneration','previousBodyHash','anchorEventCount','days']<>'{}'::jsonb THEN RAISE EXCEPTION 'Exact observation proof required';END IF;
 IF EXISTS(SELECT 1 FROM finance_observed_supplement_v1.snapshots WHERE store_id=s.store_id AND source_generation=(p_body->'source'->>'sourceGeneration')::bigint) THEN
  IF s.body=p_body AND s.body_hash=p_body_hash THEN RETURN jsonb_build_object('state','unchanged','bodyHash',s.body_hash,'sourceGeneration',s.source_generation::text,'throughDay',s.through_day::text);END IF;
  RAISE EXCEPTION 'Conflicting observed generation';
 END IF;
 IF target<>c.through_day OR target<=s.through_day OR target>DATE '2026-12-19' OR target>=(clock_timestamp() AT TIME ZONE 'Europe/London')::date OR observed<((target+1)::timestamp AT TIME ZONE 'Europe/London') OR observed>clock_timestamp() OR observed<s.observed_at OR (p_body->'source'->>'sourceGeneration') IS DISTINCT FROM g::text OR g<=s.source_generation OR (p_proof->>'previousGeneration') IS DISTINCT FROM s.source_generation::text OR (p_proof->>'previousBodyHash') IS DISTINCT FROM s.body_hash THEN RAISE EXCEPTION 'Stale or noncontiguous observed attempt';END IF;
 IF NOT EXISTS(SELECT 1 FROM finance_history_v2.prepared_sets WHERE store_id=s.store_id AND source_generation=g) OR NOT EXISTS(SELECT 1 FROM finance_daily_v1.programme WHERE singleton AND enabled AND store_id=s.store_id AND ceiling=DATE '2026-12-19') THEN RAISE EXCEPTION 'Current prepared programme required';END IF;
 IF NOT EXISTS(SELECT 1 FROM finance_review_supplement_v1.snapshots WHERE store_id=s.store_id AND snapshot_id='1063fdcb-0174-410d-82ad-e44378ecefba' AND kind='cash' AND date_from=DATE '2026-10-01' AND date_to=DATE '2026-10-31' AND NOT invalidated AND body_hash='404c2f65899a7bf812398e81d4e8748e1ee37b4a0139b9631086d9e277e106d9' AND (body->'payload'->'evidence'->'accounts'->0->>'closing')::bigint=(s.body->'source'->>'openingBankPence')::bigint) THEN RAISE EXCEPTION 'Opening cash differs';END IF;
 SELECT COALESCE(jsonb_agg(observed_day->'row' ORDER BY day),'[]'::jsonb) INTO expected FROM finance_daily_v1.reviewed_days WHERE day>s.through_day AND day<=target;
 IF jsonb_array_length(expected)<>target-s.through_day OR EXISTS(SELECT 1 FROM finance_daily_v1.reviewed_days WHERE day>s.through_day AND day<=target AND observed_day IS NULL) THEN RAISE EXCEPTION 'Finite reviewed observations missing';END IF;
 previous_count:=jsonb_array_length(s.body->'days');
 IF (p_body->'days') IS DISTINCT FROM ((s.body->'days')||expected) OR (p_body-ARRAY['observedAt','scope','source','days']) IS DISTINCT FROM (s.body-ARRAY['observedAt','scope','source','days']) OR p_body->'scope' IS DISTINCT FROM jsonb_set(s.body->'scope','{to}',to_jsonb(target::text)) OR ((p_body->'source')-ARRAY['sourceGeneration','throughDay','sourceEventManifestHash']) IS DISTINCT FROM ((s.body->'source')-ARRAY['sourceGeneration','throughDay','sourceEventManifestHash']) THEN RAISE EXCEPTION 'Observed body differs from finite reviewed additions';END IF;
 IF (SELECT count(*) FROM finance_history_v2.events WHERE store_id=s.store_id AND event_date BETWEEN c.date_from AND target)<>(p_proof->>'anchorEventCount')::bigint OR (p_proof->>'anchorEventCount')::bigint<>97851+(SELECT COALESCE(sum((observed_day->'row'->>'sourceEventCount')::bigint),0) FROM finance_daily_v1.reviewed_days WHERE day>DATE '2026-12-02' AND day<=target) THEN RAISE EXCEPTION 'Source prefix count differs';END IF;
 SELECT jsonb_agg(jsonb_build_object('date',day::text,'eventPairs',observed_day->'eventPairs') ORDER BY day) INTO expected FROM finance_daily_v1.reviewed_days WHERE day>s.through_day AND day<=target;
 IF p_proof->'days' IS DISTINCT FROM expected THEN RAISE EXCEPTION 'Exact new-day source proof required';END IF;
 FOR d IN SELECT day,observed_day,material,material_sha256 FROM finance_daily_v1.reviewed_days WHERE day>s.through_day AND day<=target ORDER BY day LOOP
  SELECT COALESCE(jsonb_agg(jsonb_build_array(source_id,row_hash) ORDER BY source_id COLLATE "C"),'[]'::jsonb) INTO actual FROM finance_history_v2.events WHERE store_id=s.store_id AND event_date=d.day;
  IF EXISTS(SELECT 1 FROM finance_daily_v1.publication_receipts WHERE store_id=s.store_id AND day=d.day AND published_at>observed) OR actual IS DISTINCT FROM d.observed_day->'eventPairs' OR d.material_sha256<>encode(sha256(convert_to(d.material::text,'UTF8')),'hex') OR NOT EXISTS(SELECT 1 FROM finance_daily_v1.publication_receipts WHERE store_id=s.store_id AND day=d.day) THEN RAISE EXCEPTION 'Live new-day source or publication receipt differs';END IF;
 END LOOP;
 INSERT INTO finance_observed_supplement_v1.snapshots(store_id,source_generation,through_day,body,body_hash,observed_at) VALUES(s.store_id,g,target,p_body,p_body_hash,observed);
 RETURN jsonb_build_object('state','published','bodyHash',p_body_hash,'sourceGeneration',g::text,'throughDay',target::text);
END $publish$;
ALTER FUNCTION finance_observed_supplement_v1.daily_refresh_input() OWNER TO daily_capability_owner;
ALTER FUNCTION finance_observed_supplement_v1.publish_daily(jsonb,text,jsonb) OWNER TO daily_capability_owner;
REVOKE ALL ON FUNCTION finance_observed_supplement_v1.guard_prefix_insert(),finance_observed_supplement_v1.protections_intact(),finance_observed_supplement_v1.daily_refresh_input(),finance_observed_supplement_v1.publish_daily(jsonb,text,jsonb) FROM PUBLIC;
GRANT USAGE ON SCHEMA finance_observed_supplement_v1 TO daily_capability_owner,daily_prepared_refresh;
GRANT SELECT,INSERT ON finance_observed_supplement_v1.snapshots TO daily_capability_owner;
CREATE POLICY observed_daily_owner_read ON finance_observed_supplement_v1.snapshots FOR SELECT TO daily_capability_owner USING(store_id='d7500000-0000-4000-8000-000000000009');
CREATE POLICY observed_daily_owner_insert ON finance_observed_supplement_v1.snapshots FOR INSERT TO daily_capability_owner WITH CHECK(store_id='d7500000-0000-4000-8000-000000000009' AND through_day BETWEEN DATE '2026-12-03' AND DATE '2026-12-19');
GRANT SELECT ON finance_history_v2.source_generations,finance_history_v2.prepared_sets,finance_history_v2.correction_versions TO daily_capability_owner;
CREATE POLICY observed_correction_owner_read ON finance_history_v2.correction_versions FOR SELECT TO daily_capability_owner USING(store_id='d7500000-0000-4000-8000-000000000009');
GRANT SELECT ON finance_review_supplement_v1.snapshots TO daily_capability_owner;
GRANT USAGE ON SCHEMA finance_review_supplement_v1 TO daily_capability_owner;
CREATE POLICY observed_opening_owner_read ON finance_review_supplement_v1.snapshots FOR SELECT TO daily_capability_owner USING(store_id='d7500000-0000-4000-8000-000000000009' AND kind='cash' AND snapshot_id='1063fdcb-0174-410d-82ad-e44378ecefba');
CREATE POLICY observed_generation_owner_read ON finance_history_v2.source_generations FOR SELECT TO daily_capability_owner USING(store_id='d7500000-0000-4000-8000-000000000009');
CREATE POLICY observed_prepared_owner_read ON finance_history_v2.prepared_sets FOR SELECT TO daily_capability_owner USING(store_id='d7500000-0000-4000-8000-000000000009');
GRANT EXECUTE ON FUNCTION finance_observed_supplement_v1.protections_intact() TO daily_capability_owner,night_scout_review_service;
GRANT EXECUTE ON FUNCTION finance_observed_supplement_v1.daily_refresh_input(),finance_observed_supplement_v1.publish_daily(jsonb,text,jsonb) TO daily_prepared_refresh;
GRANT USAGE ON SCHEMA finance_daily_v1 TO night_scout_review_service;
GRANT SELECT(day,observed_day) ON finance_daily_v1.reviewed_days TO night_scout_review_service;
CREATE POLICY observed_commitments_member_read ON finance_daily_v1.reviewed_days FOR SELECT TO night_scout_review_service USING(observed_day IS NOT NULL AND EXISTS(SELECT 1 FROM public.store_memberships WHERE store_id='d7500000-0000-4000-8000-000000000009' AND user_id=nullif(current_setting('night_scout.profit_user_id',true),'')::uuid));
DO $postflight$ BEGIN IF NOT finance_observed_supplement_v1.protections_intact() THEN RAISE EXCEPTION 'Observed protection installation differs';END IF;END $postflight$;
COMMIT;
