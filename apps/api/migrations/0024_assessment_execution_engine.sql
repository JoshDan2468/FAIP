-- Additive execution infrastructure. No model version is approved by default.
DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='faip_assessment_policy') THEN
    CREATE ROLE faip_assessment_policy NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
  END IF;
  REVOKE faip_assessment_policy FROM CURRENT_USER;
  IF EXISTS (SELECT FROM pg_roles WHERE rolname='faip_assessment_policy'
    AND (rolsuper OR rolbypassrls OR rolcanlogin OR rolinherit OR rolcreatedb OR rolcreaterole OR rolreplication))
    OR EXISTS (SELECT FROM pg_auth_members m WHERE
      m.member=(SELECT oid FROM pg_roles WHERE rolname='faip_assessment_policy') OR
      (m.roleid=(SELECT oid FROM pg_roles WHERE rolname='faip_assessment_policy') AND
       (m.member<>(SELECT oid FROM pg_roles WHERE rolname=current_user) OR NOT(m.admin_option AND NOT m.inherit_option AND NOT m.set_option))))
    OR EXISTS (SELECT FROM pg_class WHERE relowner=(SELECT oid FROM pg_roles WHERE rolname='faip_assessment_policy')) THEN
    RAISE EXCEPTION 'Unsafe assessment policy role';
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='faip_assessment_worker') THEN
    CREATE ROLE faip_assessment_worker NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
  END IF;
  REVOKE faip_assessment_worker FROM CURRENT_USER;
  IF EXISTS (SELECT FROM pg_roles WHERE rolname='faip_assessment_worker'
    AND (rolsuper OR rolbypassrls OR rolcanlogin OR rolinherit OR rolcreatedb OR rolcreaterole OR rolreplication))
    OR EXISTS (SELECT FROM pg_auth_members m WHERE
      m.member=(SELECT oid FROM pg_roles WHERE rolname='faip_assessment_worker') OR
      (m.roleid=(SELECT oid FROM pg_roles WHERE rolname='faip_assessment_worker') AND
       (m.member<>(SELECT oid FROM pg_roles WHERE rolname=current_user) OR NOT(m.admin_option AND NOT m.inherit_option AND NOT m.set_option))))
    OR EXISTS (SELECT FROM pg_class WHERE relowner=(SELECT oid FROM pg_roles WHERE rolname='faip_assessment_worker')) THEN
    RAISE EXCEPTION 'Unsafe assessment worker role';
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='faip_assessment_approver') THEN
    CREATE ROLE faip_assessment_approver NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
  END IF;
  REVOKE faip_assessment_approver FROM CURRENT_USER;
  IF EXISTS (SELECT FROM pg_roles WHERE rolname='faip_assessment_approver'
    AND (rolsuper OR rolbypassrls OR rolcanlogin OR rolinherit OR rolcreatedb OR rolcreaterole OR rolreplication))
    OR EXISTS (SELECT FROM pg_auth_members m WHERE m.member=(SELECT oid FROM pg_roles WHERE rolname='faip_assessment_approver'))
    OR EXISTS (SELECT FROM pg_auth_members m WHERE m.roleid=(SELECT oid FROM pg_roles WHERE rolname='faip_assessment_approver')
      AND ((m.member<>(SELECT oid FROM pg_roles WHERE rolname='faip_owner') AND
            (m.member<>(SELECT oid FROM pg_roles WHERE rolname=current_user) OR NOT(m.admin_option AND NOT m.inherit_option AND NOT m.set_option)))
        OR (NOT EXISTS(SELECT FROM pg_roles WHERE rolname='faip_owner') AND m.member<>(SELECT oid FROM pg_roles WHERE rolname=current_user)))) THEN
    RAISE EXCEPTION 'Unsafe assessment approver role';
  END IF;
  IF EXISTS (SELECT FROM pg_roles WHERE rolname='faip_owner') THEN
    GRANT faip_assessment_approver TO faip_owner;
  END IF;
END $$;
--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO faip_assessment_policy,faip_assessment_worker;
--> statement-breakpoint
ALTER TABLE public.engineering_assessments
  ADD COLUMN execution_request_id uuid,
  ADD COLUMN execution_lease_id uuid,
  ADD COLUMN execution_lease_until timestamptz,
  ADD COLUMN execution_attempt_count integer NOT NULL DEFAULT 0,
  ADD COLUMN execution_next_attempt_at timestamptz,
  ADD CONSTRAINT engineering_assessment_attempt_count CHECK(execution_attempt_count BETWEEN 0 AND 3),
  ADD CONSTRAINT engineering_assessment_lease_pair CHECK((execution_lease_id IS NULL)=(execution_lease_until IS NULL));
--> statement-breakpoint
CREATE UNIQUE INDEX engineering_assessment_execution_request ON public.engineering_assessments(execution_request_id) WHERE execution_request_id IS NOT NULL;
CREATE INDEX engineering_assessment_execution_queue ON public.engineering_assessments(status,execution_next_attempt_at,created_at,id)
  WHERE status IN ('queued','running');
--> statement-breakpoint
CREATE TABLE public.faip_scientific_model_approvals (
  model_version text PRIMARY KEY CHECK(model_version ~ '^legacy-v2\.1-[a-f0-9]{12}$'),
  status text NOT NULL CHECK(status IN ('approved','revoked')),
  approval_reference text NOT NULL CHECK(length(btrim(approval_reference)) BETWEEN 1 AND 500),
  recorded_by text NOT NULL CHECK(length(btrim(recorded_by)) BETWEEN 1 AND 200),
  approved_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CHECK((status='approved')=(approved_at IS NOT NULL))
);
ALTER TABLE public.faip_scientific_model_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.faip_scientific_model_approvals FORCE ROW LEVEL SECURITY;
CREATE POLICY assessment_policy_approval_read ON public.faip_scientific_model_approvals
  FOR SELECT TO faip_assessment_policy USING(true);
CREATE POLICY assessment_owner_approval_admin ON public.faip_scientific_model_approvals
  FOR ALL TO faip_assessment_approver USING(true) WITH CHECK(true);
GRANT SELECT,INSERT,UPDATE ON public.faip_scientific_model_approvals TO faip_assessment_approver;
--> statement-breakpoint
ALTER TABLE public.engineering_assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.engineering_assessments FORCE ROW LEVEL SECURITY;
CREATE POLICY assessment_policy_read ON public.engineering_assessments
  FOR SELECT TO faip_assessment_policy USING(true);
CREATE POLICY assessment_policy_update ON public.engineering_assessments
  FOR UPDATE TO faip_assessment_policy USING(true) WITH CHECK(true);
GRANT SELECT ON public.engineering_assessments,public.faip_scientific_model_approvals TO faip_assessment_policy;
GRANT UPDATE(status,completed_at,execution_metadata,model_output_snapshot,failure_code,failure_message,
  execution_request_id,execution_lease_id,execution_lease_until,execution_attempt_count,execution_next_attempt_at)
  ON public.engineering_assessments TO faip_assessment_policy;
GRANT INSERT ON public.audit_events TO faip_assessment_policy;
CREATE POLICY assessment_execution_audit ON public.audit_events FOR INSERT TO faip_assessment_policy
  WITH CHECK(scope='organisation' AND actor_user_id IS NULL
    AND action IN ('engineering.assessment.queued','engineering.assessment.started','engineering.assessment.retried',
      'engineering.assessment.completed','engineering.assessment.failed','engineering.assessment.released')
    AND target_type='engineering_assessment'
    AND metadata->>'outcome'='success');
--> statement-breakpoint
CREATE FUNCTION public.faip_assessment_output_valid(p_version text,p_output jsonb) RETURNS boolean
LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog AS $$
DECLARE t jsonb;
BEGIN
  IF jsonb_typeof(p_output)<>'object' OR (SELECT count(*) FROM jsonb_object_keys(p_output))<>7
    OR NOT (p_output ?& ARRAY['modelVersion','classification','severity','riskLabel','hydrateFlag','maxSubcooling','transient'])
    OR p_output->>'modelVersion' IS DISTINCT FROM p_version
    OR jsonb_typeof(p_output->'classification')<>'number'
    OR jsonb_typeof(p_output->'severity')<>'number'
    OR jsonb_typeof(p_output->'maxSubcooling')<>'number'
    OR jsonb_typeof(p_output->'hydrateFlag')<>'boolean'
    OR p_output->>'riskLabel' NOT IN ('LOW','MEDIUM','HIGH') THEN RETURN false; END IF;
  IF (p_output->>'classification')::numeric NOT IN (0,1,2) THEN RETURN false; END IF;
  t:=p_output->'transient';
  IF jsonb_typeof(t)<>'object' OR (SELECT count(*) FROM jsonb_object_keys(t))<>5
    OR NOT (t ?& ARRAY['time','temperatureProfile','hydrateEquilibrium','maxSubcooling','minTemperature'])
    OR jsonb_typeof(t->'time')<>'array' OR jsonb_array_length(t->'time')<>100
    OR jsonb_typeof(t->'temperatureProfile')<>'array' OR jsonb_array_length(t->'temperatureProfile')<>100
    OR EXISTS(SELECT 1 FROM jsonb_array_elements(t->'time') v WHERE jsonb_typeof(v)<>'number')
    OR EXISTS(SELECT 1 FROM jsonb_array_elements(t->'temperatureProfile') v WHERE jsonb_typeof(v)<>'number')
    OR jsonb_typeof(t->'hydrateEquilibrium')<>'number'
    OR jsonb_typeof(t->'maxSubcooling')<>'number'
    OR jsonb_typeof(t->'minTemperature')<>'number' THEN RETURN false; END IF;
  RETURN true;
EXCEPTION WHEN OTHERS THEN RETURN false;
END $$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.faip_engineering_assessment_guard() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog AS $$
DECLARE actor uuid:=nullif(current_setting('app.user_id',true),'')::uuid; member_role text;
BEGIN
  IF TG_OP='INSERT' THEN
    IF actor IS NULL THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Engineering write permission required'; END IF;
    PERFORM id FROM public.organisations WHERE id=NEW.organisation_id FOR UPDATE;
    member_role:=public.faip_organisation_role(NEW.organisation_id);
    IF member_role IS NULL OR member_role NOT IN('owner','admin','engineer') THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Engineering write permission required'; END IF;
    IF NOT EXISTS(SELECT FROM public.operating_scenario_revisions r WHERE r.organisation_id=NEW.organisation_id
      AND r.scenario_id=NEW.scenario_id AND r.version=NEW.source_scenario_revision
      AND r.snapshot->'model_inputs'=NEW.input_snapshot AND r.snapshot->'input_sources'=NEW.input_provenance_snapshot) THEN
      RAISE EXCEPTION USING ERRCODE='P0003',MESSAGE='Assessment snapshot must match its saved scenario revision';
    END IF;
    IF NEW.status<>'awaiting_scientific_authorization' OR NEW.created_by_user_id<>actor
      OR NEW.completed_at IS NOT NULL OR NEW.execution_metadata IS NOT NULL OR NEW.model_output_snapshot IS NOT NULL
      OR NEW.failure_code IS NOT NULL OR NEW.failure_message IS NOT NULL
      OR NEW.execution_request_id IS NOT NULL OR NEW.execution_lease_id IS NOT NULL
      OR NEW.execution_lease_until IS NOT NULL OR NEW.execution_attempt_count<>0 OR NEW.execution_next_attempt_at IS NOT NULL THEN
      RAISE EXCEPTION USING ERRCODE='P0003',MESSAGE='Only a prepared assessment may be created';
    END IF;
    NEW.created_at:=clock_timestamp();
    RETURN NEW;
  END IF;
  IF TG_OP='DELETE' THEN RAISE EXCEPTION USING ERRCODE='P0003',MESSAGE='Assessment snapshots are immutable'; END IF;
  IF current_user<>'faip_assessment_policy' THEN RAISE EXCEPTION USING ERRCODE='P0003',MESSAGE='Assessment transitions require the execution service'; END IF;
  IF ROW(NEW.id,NEW.organisation_id,NEW.project_id,NEW.asset_id,NEW.scenario_id,NEW.source_scenario_revision,
      NEW.input_snapshot,NEW.input_provenance_snapshot,NEW.input_snapshot_sha256,NEW.model_version,
      NEW.created_by_user_id,NEW.idempotency_key,NEW.created_at)
    IS DISTINCT FROM ROW(OLD.id,OLD.organisation_id,OLD.project_id,OLD.asset_id,OLD.scenario_id,OLD.source_scenario_revision,
      OLD.input_snapshot,OLD.input_provenance_snapshot,OLD.input_snapshot_sha256,OLD.model_version,
      OLD.created_by_user_id,OLD.idempotency_key,OLD.created_at) THEN
    RAISE EXCEPTION USING ERRCODE='P0003',MESSAGE='Assessment snapshots are immutable';
  END IF;
  IF OLD.status='awaiting_scientific_authorization' AND NEW.status='queued'
    AND OLD.completed_at IS NULL AND NEW.completed_at IS NULL AND NEW.model_output_snapshot IS NULL
    AND NEW.failure_code IS NULL AND NEW.failure_message IS NULL
    AND NEW.execution_request_id IS NOT NULL AND NEW.execution_lease_id IS NULL
    AND NEW.execution_lease_until IS NULL AND NEW.execution_attempt_count=OLD.execution_attempt_count
    AND EXISTS(SELECT FROM public.faip_scientific_model_approvals a WHERE a.model_version=NEW.model_version AND a.status='approved') THEN
    RETURN NEW;
  END IF;
  IF OLD.status='queued' AND NEW.status='running' AND NEW.execution_request_id=OLD.execution_request_id
    AND NEW.execution_attempt_count=OLD.execution_attempt_count+1 AND NEW.execution_attempt_count<=3
    AND NEW.execution_lease_id IS NOT NULL AND NEW.execution_lease_until>clock_timestamp()
    AND NEW.completed_at IS NULL AND NEW.model_output_snapshot IS NULL AND NEW.failure_code IS NULL THEN RETURN NEW; END IF;
  IF OLD.status='running' AND NEW.status='running' AND OLD.execution_lease_until<=clock_timestamp()
    AND NEW.execution_request_id=OLD.execution_request_id AND NEW.execution_lease_id IS DISTINCT FROM OLD.execution_lease_id
    AND NEW.execution_attempt_count=OLD.execution_attempt_count+1 AND NEW.execution_attempt_count<=3
    AND NEW.execution_lease_until>clock_timestamp() AND NEW.completed_at IS NULL
    AND NEW.model_output_snapshot IS NULL AND NEW.failure_code IS NULL THEN RETURN NEW; END IF;
  IF OLD.status='running' AND NEW.status='queued' AND NEW.execution_request_id=OLD.execution_request_id
    AND NEW.execution_lease_id IS NULL AND NEW.execution_lease_until IS NULL
    AND NEW.execution_attempt_count=OLD.execution_attempt_count AND NEW.execution_next_attempt_at IS NOT NULL
    AND NEW.completed_at IS NULL AND NEW.model_output_snapshot IS NULL AND NEW.failure_code IS NULL THEN RETURN NEW; END IF;
  IF OLD.status='running' AND NEW.status='awaiting_scientific_authorization'
    AND NEW.execution_request_id=OLD.execution_request_id AND NEW.execution_lease_id IS NULL AND NEW.execution_lease_until IS NULL
    AND NEW.execution_attempt_count=OLD.execution_attempt_count AND NEW.completed_at IS NULL
    AND NEW.model_output_snapshot IS NULL AND NEW.failure_code IS NULL THEN RETURN NEW; END IF;
  IF OLD.status='queued' AND NEW.status='awaiting_scientific_authorization'
    AND NEW.execution_request_id=OLD.execution_request_id AND NEW.execution_lease_id IS NULL
    AND NEW.execution_lease_until IS NULL AND NEW.execution_attempt_count=OLD.execution_attempt_count
    AND NEW.completed_at IS NULL AND NEW.model_output_snapshot IS NULL AND NEW.failure_code IS NULL
    AND NOT EXISTS(SELECT FROM public.faip_scientific_model_approvals a
      WHERE a.model_version=OLD.model_version AND a.status='approved') THEN RETURN NEW; END IF;
  IF OLD.status='running' AND NEW.status='completed' AND NEW.execution_request_id=OLD.execution_request_id
    AND NEW.execution_lease_id IS NULL AND NEW.execution_lease_until IS NULL AND OLD.execution_lease_until>clock_timestamp()
    AND NEW.execution_attempt_count=OLD.execution_attempt_count AND NEW.completed_at IS NOT NULL
    AND public.faip_assessment_output_valid(NEW.model_version,NEW.model_output_snapshot)
    AND NEW.failure_code IS NULL AND NEW.failure_message IS NULL
    AND EXISTS(SELECT FROM public.faip_scientific_model_approvals a WHERE a.model_version=NEW.model_version AND a.status='approved') THEN RETURN NEW; END IF;
  IF OLD.status='running' AND NEW.status='failed' AND NEW.execution_request_id=OLD.execution_request_id
    AND NEW.execution_lease_id IS NULL AND NEW.execution_lease_until IS NULL
    AND NEW.execution_attempt_count=OLD.execution_attempt_count AND NEW.completed_at IS NOT NULL
    AND NEW.model_output_snapshot IS NULL AND NEW.failure_code IN('MODEL_UNAVAILABLE','MODEL_TIMEOUT','INVALID_MODEL_RESPONSE','EXECUTION_FAILED')
    AND NEW.failure_message='The assessment could not be completed.' THEN RETURN NEW; END IF;
  RAISE EXCEPTION USING ERRCODE='P0003',MESSAGE='Forbidden assessment state transition';
END $$;
--> statement-breakpoint
CREATE FUNCTION public.faip_assessment_model_is_approved(p_version text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
  SELECT EXISTS(SELECT FROM public.faip_scientific_model_approvals WHERE model_version=p_version AND status='approved')
$$;
--> statement-breakpoint
CREATE FUNCTION public.faip_assessment_enqueue(p_org uuid,p_id uuid,p_request uuid) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE a public.engineering_assessments; actor uuid:=nullif(current_setting('app.user_id',true),'')::uuid; member_role text;
BEGIN
  member_role:=public.faip_organisation_role(p_org);
  IF actor IS NULL OR nullif(current_setting('app.organisation_id',true),'')::uuid IS DISTINCT FROM p_org
    OR member_role IS NULL OR member_role NOT IN('owner','admin','engineer') THEN
    RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Engineering execution permission required';
  END IF;
  SELECT * INTO a FROM public.engineering_assessments WHERE organisation_id=p_org AND id=p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0002',MESSAGE='Assessment not found'; END IF;
  IF a.execution_request_id IS NOT NULL AND a.execution_request_id<>p_request THEN
    RAISE EXCEPTION USING ERRCODE='P0003',MESSAGE='Assessment already has an execution request';
  END IF;
  IF a.execution_request_id=p_request THEN
    IF a.status='awaiting_scientific_authorization' AND public.faip_assessment_model_is_approved(a.model_version) THEN
      UPDATE public.engineering_assessments SET status='queued',execution_next_attempt_at=NULL,
        execution_metadata=jsonb_build_object('attemptCount',execution_attempt_count,'queuedAt',clock_timestamp(),'startedAt',NULL,'finishedAt',NULL)
        WHERE id=p_id;
      RETURN 'queued';
    END IF;
    RETURN a.status::text;
  END IF;
  IF a.status<>'awaiting_scientific_authorization' THEN RAISE EXCEPTION USING ERRCODE='P0003',MESSAGE='Assessment is not executable'; END IF;
  IF NOT public.faip_assessment_model_is_approved(a.model_version) THEN
    RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Scientific model approval required';
  END IF;
  UPDATE public.engineering_assessments SET status='queued',execution_request_id=p_request,execution_next_attempt_at=NULL,
    execution_metadata=jsonb_build_object('attemptCount',execution_attempt_count,'queuedAt',clock_timestamp(),'startedAt',NULL,'finishedAt',NULL)
    WHERE id=p_id;
  RETURN 'queued';
END $$;
--> statement-breakpoint
CREATE FUNCTION public.faip_assessment_claim(p_lease uuid,p_lease_seconds integer DEFAULT 120)
RETURNS TABLE(id uuid,organisation_id uuid,created_by_user_id uuid,model_version text,input_snapshot jsonb,
  input_provenance_snapshot jsonb,input_snapshot_sha256 text,execution_attempt_count integer,lease_id uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE candidate uuid;
BEGIN
  IF p_lease IS NULL OR p_lease_seconds NOT BETWEEN 1 AND 300 THEN RAISE EXCEPTION 'Invalid assessment lease'; END IF;
  SELECT a.id INTO candidate FROM public.engineering_assessments a
    WHERE ((a.status='queued' AND (a.execution_next_attempt_at IS NULL OR a.execution_next_attempt_at<=clock_timestamp()))
      OR (a.status='running' AND a.execution_lease_until<=clock_timestamp()))
      AND a.execution_attempt_count<3
      AND a.execution_request_id IS NOT NULL
      AND public.faip_assessment_model_is_approved(a.model_version)
    ORDER BY coalesce(a.execution_next_attempt_at,a.created_at),a.id FOR UPDATE SKIP LOCKED LIMIT 1;
  IF candidate IS NULL THEN RETURN; END IF;
  RETURN QUERY UPDATE public.engineering_assessments a SET status='running',execution_lease_id=p_lease,
      execution_lease_until=clock_timestamp()+make_interval(secs=>p_lease_seconds),execution_attempt_count=a.execution_attempt_count+1,
      execution_next_attempt_at=NULL,
      execution_metadata=jsonb_build_object('attemptCount',a.execution_attempt_count+1,
        'queuedAt',coalesce(a.execution_metadata->'queuedAt',to_jsonb(clock_timestamp()::text)),
        'startedAt',to_jsonb(clock_timestamp()),'finishedAt',NULL)
    WHERE a.id=candidate
    RETURNING a.id,a.organisation_id,a.created_by_user_id,a.model_version,a.input_snapshot,a.input_provenance_snapshot,
      a.input_snapshot_sha256,a.execution_attempt_count,a.execution_lease_id;
END $$;
--> statement-breakpoint
CREATE FUNCTION public.faip_assessment_complete(p_id uuid,p_lease uuid,p_hash text,p_output jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE a public.engineering_assessments;
BEGIN
  SELECT * INTO a FROM public.engineering_assessments WHERE id=p_id FOR UPDATE;
  IF NOT FOUND OR a.status<>'running' OR a.execution_lease_id IS DISTINCT FROM p_lease
    OR a.execution_lease_until<=clock_timestamp() OR a.input_snapshot_sha256<>p_hash
    OR NOT public.faip_assessment_model_is_approved(a.model_version)
    OR NOT public.faip_assessment_output_valid(a.model_version,p_output) THEN
    RAISE EXCEPTION USING ERRCODE='P0003',MESSAGE='Assessment result rejected';
  END IF;
  UPDATE public.engineering_assessments SET status='completed',completed_at=clock_timestamp(),model_output_snapshot=p_output,
    execution_lease_id=NULL,execution_lease_until=NULL,execution_next_attempt_at=NULL,failure_code=NULL,failure_message=NULL,
    execution_metadata=jsonb_build_object('attemptCount',a.execution_attempt_count,
      'queuedAt',a.execution_metadata->'queuedAt','startedAt',a.execution_metadata->'startedAt',
      'finishedAt',to_jsonb(clock_timestamp())) WHERE id=p_id;
END $$;
--> statement-breakpoint
CREATE FUNCTION public.faip_assessment_fail(p_id uuid,p_lease uuid,p_code text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE a public.engineering_assessments; retry boolean;
BEGIN
  SELECT * INTO a FROM public.engineering_assessments WHERE id=p_id FOR UPDATE;
  IF NOT FOUND OR a.status<>'running' OR a.execution_lease_id IS DISTINCT FROM p_lease OR a.execution_lease_until<=clock_timestamp()
    OR p_code NOT IN('MODEL_UNAVAILABLE','MODEL_TIMEOUT','INVALID_MODEL_RESPONSE','EXECUTION_FAILED') THEN
    RAISE EXCEPTION USING ERRCODE='P0003',MESSAGE='Assessment failure rejected';
  END IF;
  retry:=p_code IN('MODEL_UNAVAILABLE','MODEL_TIMEOUT') AND a.execution_attempt_count<3;
  IF retry THEN
    UPDATE public.engineering_assessments SET status='queued',execution_lease_id=NULL,execution_lease_until=NULL,
      execution_next_attempt_at=clock_timestamp()+make_interval(secs=>least(5,a.execution_attempt_count)),
      execution_metadata=jsonb_build_object('attemptCount',a.execution_attempt_count,'queuedAt',a.execution_metadata->'queuedAt',
        'startedAt',a.execution_metadata->'startedAt','finishedAt',NULL),failure_code=NULL,failure_message=NULL WHERE id=p_id;
    RETURN 'queued';
  END IF;
  UPDATE public.engineering_assessments SET status='failed',completed_at=clock_timestamp(),execution_lease_id=NULL,
    execution_lease_until=NULL,execution_next_attempt_at=NULL,model_output_snapshot=NULL,failure_code=p_code,
    failure_message='The assessment could not be completed.',execution_metadata=jsonb_build_object('attemptCount',a.execution_attempt_count,
      'queuedAt',a.execution_metadata->'queuedAt','startedAt',a.execution_metadata->'startedAt',
      'finishedAt',to_jsonb(clock_timestamp())) WHERE id=p_id;
  RETURN 'failed';
END $$;
--> statement-breakpoint
CREATE FUNCTION public.faip_assessment_release(p_id uuid,p_lease uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE a public.engineering_assessments;
BEGIN
  SELECT * INTO a FROM public.engineering_assessments WHERE id=p_id FOR UPDATE;
  IF NOT FOUND OR a.status<>'running' OR a.execution_lease_id IS DISTINCT FROM p_lease OR a.execution_lease_until<=clock_timestamp() THEN
    RAISE EXCEPTION USING ERRCODE='P0003',MESSAGE='Assessment release rejected';
  END IF;
  UPDATE public.engineering_assessments SET status='awaiting_scientific_authorization',execution_lease_id=NULL,
    execution_lease_until=NULL,execution_next_attempt_at=NULL,execution_metadata=jsonb_build_object('attemptCount',a.execution_attempt_count,
    'queuedAt',a.execution_metadata->'queuedAt','startedAt',a.execution_metadata->'startedAt','finishedAt',NULL) WHERE id=p_id;
END $$;
--> statement-breakpoint
CREATE FUNCTION public.faip_assessment_reap_expired() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE changed integer:=0; affected integer;
BEGIN
  UPDATE public.engineering_assessments SET status='awaiting_scientific_authorization',
    execution_next_attempt_at=NULL,execution_metadata=jsonb_build_object('attemptCount',execution_attempt_count,
      'queuedAt',execution_metadata->'queuedAt','startedAt',execution_metadata->'startedAt','finishedAt',NULL)
    WHERE status='queued' AND execution_request_id IS NOT NULL
      AND NOT public.faip_assessment_model_is_approved(model_version);
  GET DIAGNOSTICS affected=ROW_COUNT; changed:=changed+affected;
  UPDATE public.engineering_assessments SET status='awaiting_scientific_authorization',execution_lease_id=NULL,
    execution_lease_until=NULL,execution_next_attempt_at=NULL,
    execution_metadata=jsonb_build_object('attemptCount',execution_attempt_count,'queuedAt',execution_metadata->'queuedAt',
      'startedAt',execution_metadata->'startedAt','finishedAt',NULL)
    WHERE status='running' AND execution_lease_until<=clock_timestamp()
      AND NOT public.faip_assessment_model_is_approved(model_version);
  GET DIAGNOSTICS affected=ROW_COUNT; changed:=changed+affected;
  UPDATE public.engineering_assessments SET status='failed',completed_at=clock_timestamp(),execution_lease_id=NULL,
    execution_lease_until=NULL,execution_next_attempt_at=NULL,failure_code='MODEL_TIMEOUT',
    failure_message='The assessment could not be completed.',execution_metadata=jsonb_build_object('attemptCount',execution_attempt_count,
      'queuedAt',execution_metadata->'queuedAt','startedAt',execution_metadata->'startedAt','finishedAt',to_jsonb(clock_timestamp()))
    WHERE status='running' AND execution_lease_until<=clock_timestamp() AND execution_attempt_count>=3
      AND public.faip_assessment_model_is_approved(model_version);
  GET DIAGNOSTICS affected=ROW_COUNT; changed:=changed+affected; RETURN changed;
END $$;
--> statement-breakpoint
CREATE FUNCTION public.faip_assessment_execution_audit() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE action_name text;
BEGIN
  action_name:=CASE WHEN OLD.status='running' AND NEW.status='queued' THEN 'engineering.assessment.retried'
    WHEN NEW.status='queued' THEN 'engineering.assessment.queued'
    WHEN NEW.status='running' THEN 'engineering.assessment.started' WHEN NEW.status='completed' THEN 'engineering.assessment.completed'
    WHEN NEW.status='failed' THEN 'engineering.assessment.failed' WHEN NEW.status='awaiting_scientific_authorization' THEN 'engineering.assessment.released'
    ELSE 'engineering.assessment.retried' END;
  INSERT INTO public.audit_events(scope,actor_user_id,organisation_id,action,target_type,target_id,metadata)
    VALUES('organisation',NULL,NEW.organisation_id,action_name,'engineering_assessment',NEW.id,
      jsonb_build_object('outcome','success'));
  RETURN NEW;
END $$;
--> statement-breakpoint
COMMENT ON FUNCTION public.faip_assessment_enqueue(uuid,uuid,uuid) IS 'Queues an existing immutable assessment only after its exact model version has an explicit approval record.';
COMMENT ON FUNCTION public.faip_assessment_claim(uuid,integer) IS 'Atomically claims one approved assessment using row locking and a bounded lease.';
--> statement-breakpoint
GRANT CREATE ON SCHEMA public TO faip_assessment_policy;
GRANT faip_assessment_policy TO CURRENT_USER;
ALTER FUNCTION public.faip_assessment_execution_audit() OWNER TO faip_assessment_policy;
ALTER FUNCTION public.faip_assessment_model_is_approved(text) OWNER TO faip_assessment_policy;
ALTER FUNCTION public.faip_assessment_enqueue(uuid,uuid,uuid) OWNER TO faip_assessment_policy;
ALTER FUNCTION public.faip_assessment_claim(uuid,integer) OWNER TO faip_assessment_policy;
ALTER FUNCTION public.faip_assessment_complete(uuid,uuid,text,jsonb) OWNER TO faip_assessment_policy;
ALTER FUNCTION public.faip_assessment_fail(uuid,uuid,text) OWNER TO faip_assessment_policy;
ALTER FUNCTION public.faip_assessment_release(uuid,uuid) OWNER TO faip_assessment_policy;
ALTER FUNCTION public.faip_assessment_reap_expired() OWNER TO faip_assessment_policy;
REVOKE CREATE ON SCHEMA public FROM faip_assessment_policy;
REVOKE faip_assessment_policy FROM CURRENT_USER;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.faip_assessment_payload_valid(jsonb,jsonb),
  public.faip_assessment_output_valid(text,jsonb),public.faip_assessment_model_is_approved(text),
  public.faip_assessment_enqueue(uuid,uuid,uuid),public.faip_assessment_claim(uuid,integer),
  public.faip_assessment_complete(uuid,uuid,text,jsonb),public.faip_assessment_fail(uuid,uuid,text),
  public.faip_assessment_release(uuid,uuid),public.faip_assessment_reap_expired(),
  public.faip_engineering_assessment_guard(),public.faip_assessment_execution_audit() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.faip_assessment_enqueue(uuid,uuid,uuid) TO faip_runtime;
GRANT EXECUTE ON FUNCTION public.faip_organisation_role(uuid),
  public.faip_assessment_payload_valid(jsonb,jsonb),
  public.faip_assessment_output_valid(text,jsonb) TO faip_assessment_policy;
GRANT EXECUTE ON FUNCTION public.faip_assessment_claim(uuid,integer),public.faip_assessment_complete(uuid,uuid,text,jsonb),
  public.faip_assessment_fail(uuid,uuid,text),public.faip_assessment_release(uuid,uuid),public.faip_assessment_reap_expired(),
  public.faip_assessment_model_is_approved(text) TO faip_assessment_worker;
CREATE TRIGGER engineering_assessment_execution_audit AFTER UPDATE OF status ON public.engineering_assessments
  FOR EACH ROW EXECUTE FUNCTION public.faip_assessment_execution_audit();
--> statement-breakpoint
REVOKE ALL ON public.faip_scientific_model_approvals FROM PUBLIC,faip_runtime,faip_auth,faip_reporting,faip_billing,faip_payments,faip_assessment_worker;
--> statement-breakpoint
COMMENT ON TABLE public.faip_scientific_model_approvals IS 'Version-pinned scientific authorization; intentionally has no seeded approval and no application write grant.';
