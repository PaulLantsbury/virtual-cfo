-- PREPARED ONLY. Separate observed-day sidecar; does not alter financial/history tables.
-- No login, feed access, browser grants, data publication or activation.
BEGIN;
CREATE SCHEMA finance_observed_supplement_v1;
REVOKE ALL ON SCHEMA finance_observed_supplement_v1 FROM PUBLIC;
ALTER DEFAULT PRIVILEGES IN SCHEMA finance_observed_supplement_v1 REVOKE ALL ON TABLES FROM PUBLIC;
ALTER DEFAULT PRIVILEGES IN SCHEMA finance_observed_supplement_v1 REVOKE ALL ON FUNCTIONS FROM PUBLIC;
CREATE TABLE finance_observed_supplement_v1.snapshots(
 store_id uuid NOT NULL REFERENCES public.stores(id) CHECK(store_id='d7500000-0000-4000-8000-000000000009'::uuid),
 source_generation bigint NOT NULL CHECK(source_generation>0),
 through_day date NOT NULL CHECK(through_day BETWEEN DATE '2026-11-01' AND DATE '2026-12-19'),
 body jsonb NOT NULL CHECK(jsonb_typeof(body)='object' AND octet_length(body::text)<=1048576),
 body_hash text NOT NULL CHECK(body_hash~'^[a-f0-9]{64}$'),
 observed_at timestamptz NOT NULL CHECK(isfinite(observed_at) AND observed_at>=((through_day+1)::timestamp AT TIME ZONE 'Europe/London')),
 PRIMARY KEY(store_id,source_generation),
 CONSTRAINT observed_body_binding CHECK((
 body ?& ARRAY['contract','scope','source','observedAt','coverage','days','limitations'] AND body-ARRAY['contract','scope','source','observedAt','coverage','days','limitations']='{}'::jsonb
 AND body->>'contract'='synthetic-daily-observed-supplement-v1'
 AND body->'scope'=jsonb_build_object('storeId',store_id::text,'currency','GBP','timezone','Europe/London','from','2026-11-01','to',through_day::text)
 AND body->'source'->>'edition'='synthetic-history-v2-2026-11'
 AND body->'source'->>'sourceGeneration'=source_generation::text AND body->'source'->>'throughDay'=through_day::text
 AND body->'source'->>'profile'='uk-gifts-v2' AND body->'source'->>'anchor'='2024-11-01'
 AND body->>'observedAt'~'^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$' AND (body->>'observedAt')::timestamptz=observed_at
 AND body->'coverage'=jsonb_build_object('financialCosts','not-asserted','customerEconomics','not-asserted','cohortMaturity','not-asserted','cashBasis','actual-dated-synthetic-journal','analyticsBasis','simulated-session-events')
 AND jsonb_typeof(body->'days')='array' AND jsonb_array_length(body->'days')=(through_day-DATE '2026-11-01'+1)
 AND body->'days'->0->>'date'='2026-11-01' AND body->'days'->(through_day-DATE '2026-11-01')->>'date'=through_day::text
 ) IS TRUE)
);
ALTER TABLE finance_observed_supplement_v1.snapshots ENABLE ROW LEVEL SECURITY;
CREATE POLICY observed_member_read ON finance_observed_supplement_v1.snapshots FOR SELECT USING(
 store_id='d7500000-0000-4000-8000-000000000009'::uuid AND EXISTS(
 SELECT 1 FROM public.store_memberships m WHERE m.store_id=snapshots.store_id
 AND m.user_id=NULLIF(current_setting('night_scout.profit_user_id',true),'')::uuid));
CREATE FUNCTION finance_observed_supplement_v1.reject_change() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$BEGIN RAISE EXCEPTION 'Observed synthetic sidecar is immutable';END$$;
CREATE TRIGGER observed_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON finance_observed_supplement_v1.snapshots FOR EACH STATEMENT EXECUTE FUNCTION finance_observed_supplement_v1.reject_change();
REVOKE ALL ON ALL TABLES IN SCHEMA finance_observed_supplement_v1 FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA finance_observed_supplement_v1 FROM PUBLIC;
DO $browser_denial$ DECLARE role_name text;BEGIN FOREACH role_name IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP IF EXISTS(SELECT 1 FROM pg_catalog.pg_roles WHERE rolname=role_name) THEN
 EXECUTE format('REVOKE ALL ON SCHEMA finance_observed_supplement_v1 FROM %I',role_name);
 EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA finance_observed_supplement_v1 FROM %I',role_name);
 EXECUTE format('REVOKE ALL ON ALL FUNCTIONS IN SCHEMA finance_observed_supplement_v1 FROM %I',role_name);
END IF;END LOOP;END $browser_denial$;
COMMIT;
