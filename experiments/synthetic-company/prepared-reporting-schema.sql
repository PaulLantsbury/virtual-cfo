-- OFFLINE PROPOSAL ONLY. Requires history, correction and supplemental schemas.
-- No role grants, live installation, writer/feed changes or activation included.
-- SECURITY INVOKER guards fail closed unless the existing trusted source writer
-- also has the narrowly reviewed generation capability. Never grant it to readers.
BEGIN;
CREATE TABLE finance_history_v2.source_generations(
 store_id uuid PRIMARY KEY REFERENCES public.stores(id),
 generation bigint NOT NULL CHECK(generation>0)
);
-- Prevent a reset/reuse of an old generation, even for a future narrow writer.
CREATE FUNCTION finance_history_v2.guard_source_generation() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$BEGIN
 IF TG_OP='INSERT' THEN IF NEW.generation<>1 THEN RAISE EXCEPTION 'Generation must start at one'; END IF;
 ELSIF TG_OP='UPDATE' THEN IF NEW.store_id<>OLD.store_id OR NEW.generation<>OLD.generation+1 THEN RAISE EXCEPTION 'Generation must advance by one'; END IF;
 ELSE RAISE EXCEPTION 'Generation cannot be removed'; END IF;
 RETURN NEW;
END$$;
CREATE TRIGGER prepared_generation_monotonic BEFORE INSERT OR UPDATE OR DELETE ON finance_history_v2.source_generations FOR EACH ROW EXECUTE FUNCTION finance_history_v2.guard_source_generation();
CREATE TRIGGER prepared_generation_no_truncate BEFORE TRUNCATE ON finance_history_v2.source_generations FOR EACH STATEMENT EXECUTE FUNCTION finance_history_v2.reject_change();
CREATE TABLE finance_history_v2.prepared_months(
 store_id uuid NOT NULL REFERENCES public.stores(id),currency text NOT NULL CHECK(currency='GBP'),
 edition text NOT NULL,date_from date NOT NULL,date_to date NOT NULL,
 financial_version uuid NOT NULL,formula_version text NOT NULL,allocation_version text NOT NULL,
 source_generation bigint NOT NULL CHECK(source_generation>0),body jsonb NOT NULL,
 body_hash text NOT NULL CHECK(body_hash ~ '^[a-f0-9]{64}$'),prepared_at timestamptz NOT NULL,
 PRIMARY KEY(store_id,currency,edition,date_from,financial_version,formula_version,allocation_version,source_generation),
 UNIQUE(store_id,source_generation,date_from),
 CHECK(date_from=date_trunc('month',date_from)::date AND date_to=(date_from+interval '1 month - 1 day')::date),
 CHECK(pg_column_size(body)<=4194304),
 CHECK(jsonb_typeof(body)='object' AND body->>'contract'='prepared-history-financial-month-v1'),
 CHECK(body ?& ARRAY['contract','scope','financialVersionId','salesRevision','costRevision','sourceGeneration','edition','formulaVersion','allocationMethod','classificationPolicy','preparedAt','sourceAsOf','monthly','daily','cfoEvidence','rangeEvidence','analysisEvidence']),
 CHECK(jsonb_typeof(body->'scope')='object' AND (body->'scope') ?& ARRAY['storeId','currency','from','to'] AND (body->'scope')-ARRAY['storeId','currency','from','to']='{}'::jsonb),
 CHECK(body-ARRAY['contract','scope','financialVersionId','salesRevision','costRevision','sourceGeneration','edition','formulaVersion','allocationMethod','classificationPolicy','preparedAt','sourceAsOf','monthly','daily','cfoEvidence','rangeEvidence','analysisEvidence']='{}'::jsonb),
 CHECK(((body->'scope'->>'storeId')::uuid=store_id AND body->'scope'->>'currency'=currency AND (body->'scope'->>'from')::date=date_from AND (body->'scope'->>'to')::date=date_to) IS TRUE),
 CHECK(((body->>'financialVersionId')::uuid=financial_version AND body->>'edition'=edition AND body->>'formulaVersion'=formula_version AND body->>'allocationMethod'=allocation_version) IS TRUE),
 CHECK((jsonb_typeof(body->'sourceGeneration')='string' AND body->>'sourceGeneration'=source_generation::text AND (body->>'preparedAt')::timestamptz=prepared_at) IS TRUE),
 CHECK(jsonb_typeof(body->'analysisEvidence')='object'),
 CHECK(jsonb_typeof(body->'cfoEvidence')='object' AND jsonb_typeof(body->'rangeEvidence')='object'),
 CHECK(jsonb_typeof(body->'monthly')='object' AND jsonb_typeof(body->'daily')='array' AND jsonb_array_length(body->'daily')=date_to-date_from+1)
);
CREATE TABLE finance_history_v2.prepared_sets(
 store_id uuid NOT NULL REFERENCES public.stores(id),source_generation bigint NOT NULL CHECK(source_generation>0),
 body jsonb NOT NULL,set_hash text NOT NULL CHECK(set_hash ~ '^[a-f0-9]{64}$'),prepared_at timestamptz NOT NULL,
 PRIMARY KEY(store_id,source_generation),
 CHECK(pg_column_size(body)<=131072),
 CHECK((body->>'contract'='prepared-history-financial-set-v1' AND (body->>'storeId')::uuid=store_id AND body->>'currency'='GBP' AND body->>'sourceGeneration'=source_generation::text AND jsonb_typeof(body->'sourceGeneration')='string' AND jsonb_typeof(body->'months')='array' AND jsonb_array_length(body->'months') BETWEEN 1 AND 120) IS TRUE),
 CHECK(body ?& ARRAY['contract','storeId','currency','edition','sourceGeneration','months'] AND body-ARRAY['contract','storeId','currency','edition','sourceGeneration','months']='{}'::jsonb)
);
ALTER TABLE finance_history_v2.prepared_sets ENABLE ROW LEVEL SECURITY;
CREATE POLICY prepared_set_member_read ON finance_history_v2.prepared_sets FOR SELECT USING(EXISTS(SELECT 1 FROM public.store_memberships m WHERE m.store_id=prepared_sets.store_id AND m.user_id=nullif(current_setting('night_scout.profit_user_id',true),'')::uuid));
ALTER TABLE finance_history_v2.source_generations ENABLE ROW LEVEL SECURITY;
ALTER TABLE finance_history_v2.prepared_months ENABLE ROW LEVEL SECURITY;
CREATE POLICY prepared_generation_member_read ON finance_history_v2.source_generations FOR SELECT USING(EXISTS(SELECT 1 FROM public.store_memberships m WHERE m.store_id=source_generations.store_id AND m.user_id=nullif(current_setting('night_scout.profit_user_id',true),'')::uuid));
CREATE POLICY prepared_month_member_read ON finance_history_v2.prepared_months FOR SELECT USING(EXISTS(SELECT 1 FROM public.store_memberships m WHERE m.store_id=prepared_months.store_id AND m.user_id=nullif(current_setting('night_scout.profit_user_id',true),'')::uuid));

-- Once per affected store per SQL statement, not per imported source row.
-- Transition relations include only rows actually written: no-op ON CONFLICT
-- DO NOTHING and empty writes do not advance the generation.
CREATE FUNCTION finance_history_v2.bump_prepared_generation() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE relation_sql text; affected uuid; query_sql text;
BEGIN
 IF TG_OP='INSERT' THEN relation_sql:='SELECT * FROM changed_new';
 ELSIF TG_OP='DELETE' THEN relation_sql:='SELECT * FROM changed_old';
 ELSE relation_sql:='SELECT * FROM changed_new UNION ALL SELECT * FROM changed_old'; END IF;
 IF TG_TABLE_NAME='invalidations' THEN
  query_sql:='SELECT DISTINCT s.store_id FROM ('||relation_sql||') r JOIN finance_history_v2.seals s USING(snapshot_id)';
 ELSIF TG_TABLE_NAME='correction_reviews' THEN
  query_sql:='SELECT DISTINCT p.store_id FROM ('||relation_sql||') r JOIN finance_history_v2.correction_proposals p USING(proposal_id)';
 ELSE query_sql:='SELECT DISTINCT store_id FROM ('||relation_sql||') r'; END IF;
 FOR affected IN EXECUTE query_sql||' ORDER BY store_id' LOOP
  INSERT INTO finance_history_v2.source_generations(store_id,generation) VALUES(affected,1)
  ON CONFLICT(store_id) DO UPDATE SET generation=finance_history_v2.source_generations.generation+1;
 END LOOP;
 RETURN NULL;
END$$;
DO $guards$ DECLARE n text; schema_name text; BEGIN
 FOREACH n IN ARRAY ARRAY['contracts','events','orders','refunds','lines','returns','coverage','seals','invalidations','correction_proposals','correction_reviews','correction_overlays','correction_versions','correction_selections','correction_receipts','version_heads','snapshots'] LOOP
  schema_name:=CASE WHEN n='snapshots' THEN 'finance_review_supplement_v1' ELSE 'finance_history_v2' END;
  EXECUTE format('CREATE TRIGGER prepared_generation_insert AFTER INSERT ON %I.%I REFERENCING NEW TABLE AS changed_new FOR EACH STATEMENT EXECUTE FUNCTION finance_history_v2.bump_prepared_generation()',schema_name,n);
  EXECUTE format('CREATE TRIGGER prepared_generation_update AFTER UPDATE ON %I.%I REFERENCING OLD TABLE AS changed_old NEW TABLE AS changed_new FOR EACH STATEMENT EXECUTE FUNCTION finance_history_v2.bump_prepared_generation()',schema_name,n);
  EXECUTE format('CREATE TRIGGER prepared_generation_delete AFTER DELETE ON %I.%I REFERENCING OLD TABLE AS changed_old FOR EACH STATEMENT EXECUTE FUNCTION finance_history_v2.bump_prepared_generation()',schema_name,n);
  -- Most source tables already refuse truncate; this closes version_heads too.
  EXECUTE format('CREATE TRIGGER prepared_generation_no_truncate BEFORE TRUNCATE ON %I.%I FOR EACH STATEMENT EXECUTE FUNCTION finance_history_v2.reject_change()',schema_name,n);
 END LOOP;
END $guards$;
-- Do not attach to shared public.stores: unrelated store writers must gain no
-- private-schema capability requirement. The future fast reader MUST freshly
-- compare public.stores currency_code/timezone with GBP/Europe/London in its
-- authorised transaction before exposing prepared rows. No reader is added here.
-- Bootstrap existing stores conservatively. Installation must quiesce/lock source
-- writes for the whole installation transaction; no old prepared data exists.
INSERT INTO finance_history_v2.source_generations SELECT store_id,1 FROM finance_history_v2.contracts;

-- Serializes publication against the same row source writers atomically bump.
-- Caller publishes a complete expected set in ONE transaction; this trigger is
-- the per-row generation fence, not proof of complete-set/canonical validation.
CREATE FUNCTION finance_history_v2.guard_prepared_month() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE current_generation bigint;
BEGIN
 SELECT generation INTO current_generation FROM finance_history_v2.source_generations WHERE store_id=NEW.store_id FOR UPDATE;
 IF current_generation IS NULL OR current_generation<>NEW.source_generation THEN RAISE EXCEPTION 'Prepared source generation changed'; END IF;
 IF EXISTS(SELECT 1 FROM finance_history_v2.prepared_sets WHERE store_id=NEW.store_id AND source_generation=NEW.source_generation) THEN RAISE EXCEPTION 'Prepared set already sealed'; END IF;
 RETURN NEW;
END$$;
CREATE FUNCTION finance_history_v2.guard_prepared_set() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE current_generation bigint; actual jsonb;
BEGIN
 SELECT generation INTO current_generation FROM finance_history_v2.source_generations WHERE store_id=NEW.store_id FOR UPDATE;
 IF current_generation IS NULL OR current_generation<>NEW.source_generation THEN RAISE EXCEPTION 'Prepared source generation changed'; END IF;
 SELECT jsonb_agg(jsonb_build_object('from',date_from::text,'to',date_to::text,'versionId',financial_version::text,'bodyHash',body_hash) ORDER BY date_from) INTO actual FROM finance_history_v2.prepared_months WHERE store_id=NEW.store_id AND source_generation=NEW.source_generation;
 IF actual IS NULL OR actual<>NEW.body->'months' THEN RAISE EXCEPTION 'Prepared complete set does not match stored months'; END IF;
 RETURN NEW;
END$$;
CREATE TRIGGER prepared_set_generation BEFORE INSERT ON finance_history_v2.prepared_sets FOR EACH ROW EXECUTE FUNCTION finance_history_v2.guard_prepared_set();
CREATE TRIGGER prepared_set_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON finance_history_v2.prepared_sets FOR EACH STATEMENT EXECUTE FUNCTION finance_history_v2.reject_change();
CREATE TRIGGER prepared_month_generation BEFORE INSERT ON finance_history_v2.prepared_months FOR EACH ROW EXECUTE FUNCTION finance_history_v2.guard_prepared_month();
CREATE TRIGGER prepared_month_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON finance_history_v2.prepared_months FOR EACH STATEMENT EXECUTE FUNCTION finance_history_v2.reject_change();
REVOKE ALL ON finance_history_v2.source_generations,finance_history_v2.prepared_months,finance_history_v2.prepared_sets FROM PUBLIC;
REVOKE ALL ON FUNCTION finance_history_v2.bump_prepared_generation(),finance_history_v2.guard_prepared_month(),finance_history_v2.guard_source_generation(),finance_history_v2.guard_prepared_set() FROM PUBLIC;
COMMIT;
