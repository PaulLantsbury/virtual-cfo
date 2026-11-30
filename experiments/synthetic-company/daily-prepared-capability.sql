-- OFFLINE AMENDMENT ONLY. Requires the separately reviewed prepared schema.
-- No credentials, new login, schedule, provider or source financial-write grant.
BEGIN;
DO $preflight$ BEGIN
 IF to_regclass('finance_history_v2.prepared_sets') IS NULL OR to_regclass('finance_daily_v1.programme') IS NULL OR NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='night_scout_review_service') OR EXISTS(SELECT 1 FROM pg_roles WHERE rolname='daily_prepared_refresh') THEN RAISE EXCEPTION 'Exact existing service and fresh prepared capability required'; END IF;
 IF EXISTS(SELECT 1 FROM finance_daily_v1.programme WHERE store_id<>'d7500000-0000-4000-8000-000000000009'::uuid) THEN RAISE EXCEPTION 'Synthetic programme scope differs'; END IF;
END $preflight$;
CREATE ROLE daily_prepared_refresh NOLOGIN NOINHERIT NOSUPERUSER NOBYPASSRLS NOCREATEROLE NOCREATEDB;
-- The generic prepared-schema member policy is scoped to its existing trusted
-- reporting role, so background writers need no membership-table privilege.
ALTER POLICY prepared_generation_member_read ON finance_history_v2.source_generations TO night_scout_review_service;
ALTER POLICY prepared_month_member_read ON finance_history_v2.prepared_months TO night_scout_review_service;
ALTER POLICY prepared_set_member_read ON finance_history_v2.prepared_sets TO night_scout_review_service;
-- Existing trusted reporting role reads these derived tables only through the
-- member policies above. No browser role or source-write authority is added.
GRANT SELECT ON finance_history_v2.source_generations,finance_history_v2.prepared_months,finance_history_v2.prepared_sets TO night_scout_review_service;
GRANT USAGE ON SCHEMA finance_history_v2 TO daily_prepared_refresh;
GRANT SELECT,INSERT,UPDATE(generation) ON finance_history_v2.source_generations TO daily_capability_owner;
CREATE POLICY daily_prepared_generation_scope ON finance_history_v2.source_generations TO daily_capability_owner USING(store_id='d7500000-0000-4000-8000-000000000009'::uuid) WITH CHECK(store_id='d7500000-0000-4000-8000-000000000009'::uuid);
GRANT SELECT,UPDATE(generation) ON finance_history_v2.source_generations TO daily_prepared_refresh;
CREATE POLICY prepared_refresh_generation_scope ON finance_history_v2.source_generations TO daily_prepared_refresh USING(store_id='d7500000-0000-4000-8000-000000000009'::uuid) WITH CHECK(store_id='d7500000-0000-4000-8000-000000000009'::uuid);
GRANT SELECT,INSERT ON finance_history_v2.prepared_months,finance_history_v2.prepared_sets TO daily_prepared_refresh;
CREATE POLICY prepared_refresh_month_scope ON finance_history_v2.prepared_months TO daily_prepared_refresh USING(store_id='d7500000-0000-4000-8000-000000000009'::uuid) WITH CHECK(store_id='d7500000-0000-4000-8000-000000000009'::uuid);
CREATE POLICY prepared_refresh_set_scope ON finance_history_v2.prepared_sets TO daily_prepared_refresh USING(store_id='d7500000-0000-4000-8000-000000000009'::uuid) WITH CHECK(store_id='d7500000-0000-4000-8000-000000000009'::uuid);
DO $source_reads$ DECLARE n text; BEGIN
 FOREACH n IN ARRAY ARRAY['contracts','events','orders','refunds','lines','returns','coverage','seals','correction_proposals','correction_overlays','correction_versions','correction_selections','version_heads'] LOOP
  EXECUTE format('GRANT SELECT ON finance_history_v2.%I TO daily_prepared_refresh',n);
  EXECUTE format('CREATE POLICY prepared_refresh_source_scope ON finance_history_v2.%I FOR SELECT TO daily_prepared_refresh USING(store_id=''d7500000-0000-4000-8000-000000000009''::uuid)',n);
 END LOOP;
END $source_reads$;
GRANT SELECT ON finance_history_v2.invalidations,finance_history_v2.correction_reviews TO daily_prepared_refresh;
CREATE POLICY prepared_refresh_invalidation_scope ON finance_history_v2.invalidations FOR SELECT TO daily_prepared_refresh USING(snapshot_id IN(SELECT snapshot_id FROM finance_history_v2.seals WHERE store_id='d7500000-0000-4000-8000-000000000009'::uuid));
CREATE POLICY prepared_refresh_review_scope ON finance_history_v2.correction_reviews FOR SELECT TO daily_prepared_refresh USING(proposal_id IN(SELECT proposal_id FROM finance_history_v2.correction_proposals WHERE store_id='d7500000-0000-4000-8000-000000000009'::uuid));
GRANT SELECT(id,currency_code,timezone) ON public.stores TO daily_prepared_refresh;
CREATE POLICY prepared_refresh_store_scope ON public.stores FOR SELECT TO daily_prepared_refresh USING(id='d7500000-0000-4000-8000-000000000009'::uuid);
-- Bind exactly the already authorised non-inheriting runtime login; no guessed
-- account identifier, new credential, expiry extension or role administration.
DO $bind_existing_login$ DECLARE runtime_login text; count_logins integer; BEGIN
 SELECT count(*),min(m.rolname) INTO count_logins,runtime_login FROM pg_auth_members a JOIN pg_roles r ON r.oid=a.roleid JOIN pg_roles m ON m.oid=a.member WHERE r.rolname='daily_capability_invoker' AND m.rolcanlogin AND NOT m.rolsuper AND NOT m.rolbypassrls AND NOT m.rolinherit AND NOT m.rolcreaterole AND NOT m.rolcreatedb AND NOT a.admin_option AND NOT a.inherit_option AND a.set_option;
 IF count_logins<>1 THEN RAISE EXCEPTION 'Exactly one existing restricted daily login required'; END IF;
 EXECUTE format('GRANT daily_prepared_refresh TO %I WITH ADMIN FALSE, INHERIT FALSE, SET TRUE',runtime_login);
END $bind_existing_login$;
COMMIT;
