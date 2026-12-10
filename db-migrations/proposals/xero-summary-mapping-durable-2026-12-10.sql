-- PROPOSAL ONLY. New scoped owner authority requires exact owner approval.
-- Reuses saved directories and legacy owner anchor; does not modify legacy rows.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='30s';
CREATE TABLE xero_v1.summary_directory_receipts (
 connection_id uuid NOT NULL REFERENCES xero_v1.connections(id),
 retrieved_at timestamptz NOT NULL,
 tenant_id text NOT NULL,
 source_snapshot_id text NOT NULL CHECK(length(source_snapshot_id) BETWEEN 1 AND 256),
 snapshot_digest text NOT NULL CHECK(snapshot_digest ~ '^[a-f0-9]{64}$'),
 account_count integer NOT NULL CHECK(account_count BETWEEN 1 AND 1000),
 complete boolean NOT NULL CHECK(complete),
 account_codes jsonb NOT NULL CHECK(jsonb_typeof(account_codes)='object'),
 reviewed_by uuid NOT NULL REFERENCES auth.users(id),
 reviewed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(connection_id,retrieved_at)
);
ALTER TABLE xero_v1.summary_directory_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON xero_v1.summary_directory_receipts FROM PUBLIC,anon,authenticated,service_role;
CREATE TABLE xero_v1.summary_mapping_versions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 connection_id uuid NOT NULL REFERENCES xero_v1.connections(id),
 tenant_id text NOT NULL,
 version integer NOT NULL CHECK(version>0),
 effective_from date NOT NULL,
 confirmed_by uuid NOT NULL REFERENCES auth.users(id),
 confirmed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 directory_revision text NOT NULL,
 directory_retrieved_at timestamptz NOT NULL,
 previous_version_id uuid,
 mapping jsonb NOT NULL,
 UNIQUE(connection_id,version), UNIQUE(connection_id,effective_from),
 UNIQUE(id,connection_id), UNIQUE(previous_version_id),
 FOREIGN KEY(previous_version_id,connection_id) REFERENCES xero_v1.summary_mapping_versions(id,connection_id),
 CHECK((version=1 AND previous_version_id IS NULL) OR (version>1 AND previous_version_id IS NOT NULL))
);
CREATE TABLE xero_v1.summary_mapping_audit (
 mapping_version_id uuid PRIMARY KEY REFERENCES xero_v1.summary_mapping_versions(id),
 actor_id uuid NOT NULL REFERENCES auth.users(id),
 occurred_at timestamptz NOT NULL,
 action text NOT NULL CHECK(action='confirmed')
);
ALTER TABLE xero_v1.summary_mapping_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE xero_v1.summary_mapping_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON xero_v1.summary_mapping_versions,xero_v1.summary_mapping_audit FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION xero_v1._summary_immutable() RETURNS trigger LANGUAGE plpgsql
SET search_path=pg_catalog AS $$ BEGIN RAISE EXCEPTION 'Immutable Xero mapping'; END $$;
CREATE TRIGGER summary_receipts_immutable BEFORE UPDATE OR DELETE ON xero_v1.summary_directory_receipts FOR EACH ROW EXECUTE FUNCTION xero_v1._summary_immutable();
CREATE TRIGGER summary_versions_immutable BEFORE UPDATE OR DELETE ON xero_v1.summary_mapping_versions FOR EACH ROW EXECUTE FUNCTION xero_v1._summary_immutable();
CREATE TRIGGER summary_audit_immutable BEFORE UPDATE OR DELETE ON xero_v1.summary_mapping_audit FOR EACH ROW EXECUTE FUNCTION xero_v1._summary_immutable();

-- Fail-closed public proposal. A separately approved PRIVATE installation must
-- replace only this body with exact approved store/connection/owner UUID constants.
-- No runtime user input, environment variable or historical grant populates it.
CREATE FUNCTION xero_v1._summary_scope()
RETURNS TABLE(store_id uuid,connection_id uuid,owner_id uuid)
LANGUAGE sql SET search_path=pg_catalog AS $$ SELECT NULL::uuid,NULL::uuid,NULL::uuid $$;

CREATE FUNCTION xero_v1._summary_directory(p_store_id uuid,p_connection_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET timezone='UTC' AS $$
DECLARE c xero_v1.connections%ROWTYPE; stamp timestamptz; accounts jsonb; revision text; prior uuid; receipt xero_v1.summary_directory_receipts%ROWTYPE; raw_digest text;
BEGIN
 IF auth.uid() IS NULL OR NOT EXISTS(SELECT 1 FROM public.store_memberships WHERE store_id=p_store_id AND user_id=auth.uid()) THEN RAISE EXCEPTION 'Mapping access unavailable'; END IF;
 IF p_connection_id IS NULL AND (SELECT count(*) FROM xero_v1.connections WHERE store_id=p_store_id AND retired_at IS NULL)<>1 THEN RAISE EXCEPTION 'Xero connection unavailable'; END IF;
 SELECT * INTO c FROM xero_v1.connections WHERE (p_connection_id IS NULL OR id=p_connection_id) AND store_id=p_store_id AND retired_at IS NULL;
 IF c.id IS NULL THEN RAISE EXCEPTION 'Xero connection unavailable'; END IF;
 SELECT max(retrieved_at) INTO stamp FROM xero_v1.account_directories WHERE connection_id=c.id;
 IF stamp IS NULL THEN RAISE EXCEPTION 'Xero directory review required'; END IF;
 SELECT jsonb_agg(jsonb_build_object('id',account_id,'name',account_name,'type',account_type,'status',account_status) ORDER BY account_id)
 INTO accounts FROM xero_v1.account_directories WHERE connection_id=c.id AND retrieved_at=stamp;
 IF jsonb_array_length(accounts)>1000 OR EXISTS(SELECT 1 FROM jsonb_array_elements(accounts) a WHERE a->>'status' NOT IN ('ACTIVE','ARCHIVED') OR (a->>'status'='ACTIVE' AND a->>'type' NOT IN ('REVENUE','SALES','DIRECTCOSTS','EXPENSE','OVERHEADS','DEPRECIATN','BANK','CURRENT','CURRLIAB','EQUITY','FIXED','INVENTORY','NONCURRENT','PREPAYMENT','TERMLIAB'))) THEN RAISE EXCEPTION 'Xero directory review required'; END IF;
 raw_digest:=encode(sha256(convert_to(accounts::text,'UTF8')),'hex');
 SELECT * INTO receipt FROM xero_v1.summary_directory_receipts WHERE connection_id=c.id AND retrieved_at=stamp;
 IF receipt.connection_id IS NULL OR receipt.tenant_id<>c.tenant_id OR NOT receipt.complete OR receipt.account_count<>jsonb_array_length(accounts) OR receipt.snapshot_digest<>raw_digest THEN RAISE EXCEPTION 'Xero directory review required'; END IF;
 -- Codes are accepted capture metadata, never guessed from names or IDs.
 IF EXISTS(SELECT 1 FROM jsonb_each(receipt.account_codes) e WHERE jsonb_typeof(e.value)<>'string' OR length(e.value#>>'{}') NOT BETWEEN 1 AND 256 OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(accounts) a WHERE a->>'id'=e.key)) OR EXISTS(SELECT 1 FROM jsonb_array_elements(accounts) a WHERE a->>'status'='ACTIVE' AND a->>'type' IN ('REVENUE','SALES','DIRECTCOSTS','EXPENSE','OVERHEADS','DEPRECIATN') AND NOT (receipt.account_codes ? (a->>'id'))) THEN RAISE EXCEPTION 'Xero directory review required'; END IF;
 SELECT jsonb_agg(a || CASE WHEN receipt.account_codes ? (a->>'id') THEN jsonb_build_object('code',receipt.account_codes->>(a->>'id')) ELSE '{}'::jsonb END ORDER BY a->>'id') INTO accounts FROM jsonb_array_elements(accounts) a;
 revision:=encode(sha256(convert_to(jsonb_build_object('connectionId',c.id,'tenantId',c.tenant_id,'retrievedAt',stamp,'sourceSnapshotId',receipt.source_snapshot_id,'accounts',accounts)::text,'UTF8')),'hex');
 SELECT id INTO prior FROM xero_v1.summary_mapping_versions WHERE connection_id=c.id ORDER BY version DESC LIMIT 1;
 RETURN jsonb_build_object('storeId',c.store_id,'connectionId',c.id,'tenantId',c.tenant_id,'retrievedAt',to_char(stamp,'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),'revision',revision,'previousVersionId',prior,'accounts',accounts);
END $$;

CREATE FUNCTION xero_v1._summary_view(p_id uuid,p_directory jsonb)
RETURNS jsonb LANGUAGE sql SET search_path=pg_catalog SET timezone='UTC' AS $$
 SELECT jsonb_build_object('storeId',c.store_id,'connectionId',v.connection_id,'tenantId',v.tenant_id,
 'mappingVersionId',v.id,'effectiveFrom',v.effective_from,'confirmedAt',to_char(v.confirmed_at,'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
 'mapping',v.mapping,'readiness',jsonb_build_object('available',v.directory_revision=p_directory->>'revision',
 'reason',CASE WHEN v.directory_revision=p_directory->>'revision' THEN NULL ELSE 'account_directory_changed' END),'shopifyComparison','not_requested')
 FROM xero_v1.summary_mapping_versions v JOIN xero_v1.connections c ON c.id=v.connection_id WHERE v.id=p_id
$$;

CREATE FUNCTION public.xero_summary_mapping_directory(p_store_id uuid,p_connection_id uuid)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$
 SELECT xero_v1._summary_directory(p_store_id,p_connection_id)
$$;
CREATE FUNCTION xero_v1._summary_history(p_store_id uuid,p_connection_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE d jsonb; result jsonb;
BEGIN
 d:=xero_v1._summary_directory(p_store_id,p_connection_id);
 SELECT coalesce(jsonb_agg(xero_v1._summary_view(id,d) ORDER BY version),'[]'::jsonb) INTO result FROM xero_v1.summary_mapping_versions WHERE connection_id=p_connection_id;
 RETURN result;
END $$;
CREATE FUNCTION public.xero_summary_mapping_history(p_store_id uuid,p_connection_id uuid)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$
 SELECT xero_v1._summary_history(p_store_id,p_connection_id)
$$;

CREATE FUNCTION xero_v1._summary_confirm(p_store_id uuid,p_connection_id uuid,p_effective_from date,p_mapping jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog SET timezone='UTC' AS $$
DECLARE d jsonb; c xero_v1.connections%ROWTYPE; owner_id uuid; prior xero_v1.summary_mapping_versions%ROWTYPE;
 line jsonb; account jsonb; aid text; seen text[]:='{}'; leaves text[]:=ARRAY['total_revenue','cogs','fulfilment_costs','performance_marketing','salaries','other_overheads','depreciation_amortisation','interest','tax']; found_lines text[]:='{}'; new_id uuid; confirmed timestamptz:=clock_timestamp();
BEGIN
 IF auth.uid() IS NULL OR NOT EXISTS(SELECT 1 FROM xero_v1._summary_scope() b WHERE b.store_id=p_store_id AND b.connection_id=p_connection_id AND b.owner_id=auth.uid()) THEN RAISE EXCEPTION 'Mapping access unavailable'; END IF;
 -- Consistent lock order: store -> connection -> membership -> saved source tables.
 PERFORM 1 FROM public.stores WHERE id=p_store_id AND is_active FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Mapping access unavailable'; END IF;
 SELECT * INTO c FROM xero_v1.connections WHERE id=p_connection_id AND store_id=p_store_id AND retired_at IS NULL FOR UPDATE;
 IF c.id IS NULL THEN RAISE EXCEPTION 'Xero connection unavailable'; END IF;
 PERFORM 1 FROM public.store_memberships WHERE store_id=p_store_id AND user_id=auth.uid() FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Mapping access unavailable'; END IF;
 -- Prevent directory append/change and legacy owner-anchor movement mid-command.
 LOCK TABLE xero_v1.account_directories,xero_v1.mapping_versions,xero_v1.summary_directory_receipts IN SHARE MODE;
 SELECT confirmed_by INTO owner_id FROM xero_v1.mapping_versions WHERE connection_id=c.id ORDER BY version DESC LIMIT 1;
 IF owner_id IS NULL OR owner_id<>auth.uid() THEN RAISE EXCEPTION 'Mapping access unavailable'; END IF;
 d:=xero_v1._summary_directory(p_store_id,p_connection_id);
 SELECT * INTO prior FROM xero_v1.summary_mapping_versions WHERE connection_id=c.id ORDER BY version DESC LIMIT 1;
 IF p_effective_from IS NULL OR NOT isfinite(p_effective_from) OR (prior.id IS NOT NULL AND p_effective_from<=prior.effective_from) THEN RAISE EXCEPTION 'Xero mapping changed'; END IF;
 IF p_mapping IS NULL OR jsonb_typeof(p_mapping)<>'object' OR (SELECT array_agg(k ORDER BY k) FROM jsonb_object_keys(p_mapping) k) IS DISTINCT FROM ARRAY['directoryRevision','previousVersionId','summary'] THEN RAISE EXCEPTION 'Invalid mapping request'; END IF;
 IF p_mapping->>'directoryRevision' IS DISTINCT FROM d->>'revision' OR p_mapping->'previousVersionId' IS DISTINCT FROM coalesce(to_jsonb(prior.id),'null'::jsonb) THEN RAISE EXCEPTION 'Xero mapping changed'; END IF;
 IF jsonb_typeof(p_mapping->'summary') IS DISTINCT FROM 'object' OR (SELECT array_agg(k ORDER BY k) FROM jsonb_object_keys(p_mapping->'summary') k) IS DISTINCT FROM ARRAY['effectiveFrom','lines']
 OR p_mapping->'summary'->>'effectiveFrom' IS DISTINCT FROM p_effective_from::text OR jsonb_typeof(p_mapping->'summary'->'lines') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Invalid mapping request'; END IF;
 IF jsonb_array_length(p_mapping->'summary'->'lines')<>9 THEN RAISE EXCEPTION 'Invalid mapping request'; END IF;
 FOR line IN SELECT value FROM jsonb_array_elements(p_mapping->'summary'->'lines') LOOP
  IF jsonb_typeof(line)<>'object' OR (SELECT array_agg(k ORDER BY k) FROM jsonb_object_keys(line) k) IS DISTINCT FROM ARRAY['accountIds','disposition','line']
   OR jsonb_typeof(line->'line') IS DISTINCT FROM 'string' OR jsonb_typeof(line->'disposition') IS DISTINCT FROM 'string' OR NOT (line->>'line'=ANY(leaves)) OR line->>'line'=ANY(found_lines)
   OR line->>'disposition' NOT IN ('mapped','not_applicable') OR jsonb_typeof(line->'accountIds') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Invalid mapping request'; END IF;
  found_lines:=array_append(found_lines,line->>'line');
  IF (line->>'disposition'='mapped' AND jsonb_array_length(line->'accountIds')=0) OR (line->>'disposition'='not_applicable' AND jsonb_array_length(line->'accountIds')<>0) THEN RAISE EXCEPTION 'Invalid mapping request'; END IF;
  FOR account IN SELECT value FROM jsonb_array_elements(line->'accountIds') LOOP
   IF jsonb_typeof(account)<>'string' THEN RAISE EXCEPTION 'Invalid mapping request'; END IF;
   aid:=account#>>'{}';
   IF aid=ANY(seen) THEN RAISE EXCEPTION 'Xero mapping review required'; END IF;
   SELECT value INTO account FROM jsonb_array_elements(d->'accounts') WHERE value->>'id'=aid;
   IF account IS NULL OR account->>'status'<>'ACTIVE' OR
    (line->>'line'='total_revenue' AND account->>'type' NOT IN ('REVENUE','SALES')) OR
    (line->>'line'<>'total_revenue' AND account->>'type' NOT IN ('DIRECTCOSTS','EXPENSE','OVERHEADS','DEPRECIATN')) THEN RAISE EXCEPTION 'Xero mapping review required'; END IF;
   seen:=array_append(seen,aid);
  END LOOP;
 END LOOP;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(d->'accounts') a WHERE a->>'status'='ACTIVE' AND a->>'type' IN ('REVENUE','SALES','DIRECTCOSTS','EXPENSE','OVERHEADS','DEPRECIATN') AND NOT (a->>'id'=ANY(seen))) THEN RAISE EXCEPTION 'Xero mapping review required'; END IF;
 INSERT INTO xero_v1.summary_mapping_versions(connection_id,tenant_id,version,effective_from,confirmed_by,confirmed_at,directory_revision,directory_retrieved_at,previous_version_id,mapping)
 VALUES(c.id,c.tenant_id,coalesce(prior.version,0)+1,p_effective_from,auth.uid(),confirmed,d->>'revision',(d->>'retrievedAt')::timestamptz,prior.id,p_mapping) RETURNING id INTO new_id;
 INSERT INTO xero_v1.summary_mapping_audit VALUES(new_id,auth.uid(),confirmed,'confirmed');
 RETURN xero_v1._summary_view(new_id,d);
END $$;
CREATE FUNCTION public.xero_summary_mapping_confirm(p_store_id uuid,p_connection_id uuid,p_effective_from date,p_mapping jsonb)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path=pg_catalog AS $$
 SELECT xero_v1._summary_confirm(p_store_id,p_connection_id,p_effective_from,p_mapping)
$$;
REVOKE ALL ON FUNCTION xero_v1._summary_scope(),xero_v1._summary_immutable(),xero_v1._summary_directory(uuid,uuid),xero_v1._summary_view(uuid,jsonb),xero_v1._summary_history(uuid,uuid),xero_v1._summary_confirm(uuid,uuid,date,jsonb),public.xero_summary_mapping_directory(uuid,uuid),public.xero_summary_mapping_history(uuid,uuid),public.xero_summary_mapping_confirm(uuid,uuid,date,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION xero_v1._summary_directory(uuid,uuid),xero_v1._summary_history(uuid,uuid),xero_v1._summary_confirm(uuid,uuid,date,jsonb),public.xero_summary_mapping_directory(uuid,uuid),public.xero_summary_mapping_history(uuid,uuid),public.xero_summary_mapping_confirm(uuid,uuid,date,jsonb) TO authenticated;
-- xero_v1 USAGE is already present for deployed member readers; no new credential.
COMMIT;
