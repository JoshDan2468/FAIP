CREATE FUNCTION public.faip_assessment_payload_valid(p_inputs jsonb,p_sources jsonb) RETURNS boolean
LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog AS $$
DECLARE field_name text; input_value jsonb; source_value jsonb;
DECLARE fields text[]:=ARRAY['T_inlet','P_inlet','Q_gas','Q_oil','Q_water','D_pipe','T_seawater','gas_gravity','oil_API','salinity','H2S','CO2','wax_content','asphaltene_index','insulation','chemical_injection','age_days','shutdown_time'];
BEGIN
 IF jsonb_typeof(p_inputs)<>'object' OR jsonb_typeof(p_sources)<>'object' THEN RETURN false; END IF;
 IF (SELECT count(*) FROM jsonb_object_keys(p_inputs))<>18
   OR (SELECT count(*) FROM jsonb_object_keys(p_sources))<>18 THEN RETURN false; END IF;
 FOREACH field_name IN ARRAY fields LOOP
  IF NOT (p_inputs ? field_name) OR NOT (p_sources ? field_name) THEN RETURN false; END IF;
  input_value:=p_inputs->field_name; source_value:=p_sources->field_name;
  IF jsonb_typeof(input_value)<>'number' OR jsonb_typeof(source_value)<>'string'
    OR length(btrim(source_value #>> '{}')) NOT BETWEEN 1 AND 500
    OR abs((input_value #>> '{}')::numeric)>1.7976931348623157e308::numeric THEN RETURN false; END IF;
  IF field_name='insulation' AND (input_value #>> '{}')::numeric<>trunc((input_value #>> '{}')::numeric) THEN RETURN false; END IF;
 END LOOP;
 RETURN true;
END $$;
--> statement-breakpoint
CREATE TYPE "public"."engineering_assessment_status" AS ENUM('draft', 'awaiting_scientific_authorization', 'queued', 'running', 'completed', 'failed');--> statement-breakpoint
CREATE TABLE "engineering_assessments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"asset_id" uuid NOT NULL,
	"scenario_id" uuid NOT NULL,
	"source_scenario_revision" integer NOT NULL,
	"input_snapshot" jsonb NOT NULL,
	"input_provenance_snapshot" jsonb NOT NULL,
	"input_snapshot_sha256" text NOT NULL,
	"model_version" text NOT NULL,
	"status" "engineering_assessment_status" DEFAULT 'awaiting_scientific_authorization' NOT NULL,
	"created_by_user_id" uuid NOT NULL,
	"idempotency_key" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	"execution_metadata" jsonb,
	"model_output_snapshot" jsonb,
	"failure_code" text,
	"failure_message" text,
	CONSTRAINT "engineering_assessment_tenant_id" UNIQUE("organisation_id","id"),
	CONSTRAINT "engineering_assessment_idempotency" UNIQUE("organisation_id","idempotency_key"),
	CONSTRAINT "engineering_assessment_scenario_revision_model" UNIQUE("organisation_id","scenario_id","source_scenario_revision","model_version"),
	CONSTRAINT "engineering_assessment_snapshot_valid" CHECK ("engineering_assessments"."source_scenario_revision">0 AND "engineering_assessments"."input_snapshot_sha256" ~ '^[a-f0-9]{64}$' AND "engineering_assessments"."model_version" ~ '^legacy-v2\.1-[a-f0-9]{12}$' AND public.faip_assessment_payload_valid("engineering_assessments"."input_snapshot","engineering_assessments"."input_provenance_snapshot")),
	CONSTRAINT "engineering_assessment_lifecycle_valid" CHECK (("engineering_assessments"."status" IN ('draft','awaiting_scientific_authorization','queued','running') AND "engineering_assessments"."completed_at" IS NULL AND "engineering_assessments"."model_output_snapshot" IS NULL AND "engineering_assessments"."failure_code" IS NULL AND "engineering_assessments"."failure_message" IS NULL) OR ("engineering_assessments"."status"='completed' AND "engineering_assessments"."completed_at" IS NOT NULL AND "engineering_assessments"."model_output_snapshot" IS NOT NULL AND jsonb_typeof("engineering_assessments"."model_output_snapshot")='object' AND "engineering_assessments"."failure_code" IS NULL AND "engineering_assessments"."failure_message" IS NULL) OR ("engineering_assessments"."status"='failed' AND "engineering_assessments"."completed_at" IS NOT NULL AND "engineering_assessments"."model_output_snapshot" IS NULL AND "engineering_assessments"."failure_code" IN ('MODEL_UNAVAILABLE','MODEL_TIMEOUT','INVALID_MODEL_RESPONSE','EXECUTION_FAILED') AND "engineering_assessments"."failure_message"='The assessment could not be completed.')),
	CONSTRAINT "engineering_assessment_execution_metadata_object" CHECK ("engineering_assessments"."execution_metadata" IS NULL OR jsonb_typeof("engineering_assessments"."execution_metadata")='object')
);
--> statement-breakpoint
ALTER TABLE "operating_scenario_revisions" ADD CONSTRAINT "operating_scenario_revision_tenant_version" UNIQUE("organisation_id","scenario_id","version");--> statement-breakpoint
ALTER TABLE "operating_scenarios" ADD CONSTRAINT "operating_scenario_tenant_asset_identity" UNIQUE("organisation_id","asset_id","id");--> statement-breakpoint
ALTER TABLE "pipeline_assets" ADD CONSTRAINT "pipeline_asset_tenant_project_identity" UNIQUE("organisation_id","id","project_id");--> statement-breakpoint
ALTER TABLE "engineering_assessments" ADD CONSTRAINT "engineering_assessment_project_tenant" FOREIGN KEY ("organisation_id","project_id") REFERENCES "public"."engineering_projects"("organisation_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "engineering_assessments" ADD CONSTRAINT "engineering_assessment_asset_project_tenant" FOREIGN KEY ("organisation_id","asset_id","project_id") REFERENCES "public"."pipeline_assets"("organisation_id","id","project_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "engineering_assessments" ADD CONSTRAINT "engineering_assessment_scenario_asset_tenant" FOREIGN KEY ("organisation_id","asset_id","scenario_id") REFERENCES "public"."operating_scenarios"("organisation_id","asset_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "engineering_assessments" ADD CONSTRAINT "engineering_assessment_source_revision_tenant" FOREIGN KEY ("organisation_id","scenario_id","source_scenario_revision") REFERENCES "public"."operating_scenario_revisions"("organisation_id","scenario_id","version") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "engineering_assessments" ADD CONSTRAINT "engineering_assessment_creator" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "engineering_assessments_workspace_history" ON "engineering_assessments" USING btree ("organisation_id","created_at" desc,"id" desc);--> statement-breakpoint
CREATE INDEX "engineering_assessments_scenario_history" ON "engineering_assessments" USING btree ("organisation_id","scenario_id","source_scenario_revision" desc);--> statement-breakpoint
REVOKE ALL ON FUNCTION public.faip_assessment_payload_valid(jsonb,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.faip_assessment_payload_valid(jsonb,jsonb) TO faip_runtime;
--> statement-breakpoint
ALTER TABLE public.engineering_assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.engineering_assessments FORCE ROW LEVEL SECURITY;
GRANT SELECT,INSERT ON public.engineering_assessments TO faip_runtime;
CREATE POLICY engineering_assessments_read ON public.engineering_assessments FOR SELECT TO faip_runtime USING(public.faip_organisation_role(organisation_id) IS NOT NULL);
CREATE POLICY engineering_assessments_prepare ON public.engineering_assessments FOR INSERT TO faip_runtime WITH CHECK(public.faip_organisation_role(organisation_id) IN('owner','admin','engineer'));
--> statement-breakpoint
CREATE FUNCTION public.faip_engineering_assessment_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
DECLARE actor uuid:=nullif(current_setting('app.user_id',true),'')::uuid; member_role text;
BEGIN
 IF TG_OP<>'INSERT' THEN RAISE EXCEPTION USING ERRCODE='P0003',MESSAGE='Assessment snapshots are immutable'; END IF;
 IF actor IS NULL THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Engineering write permission required'; END IF;
 PERFORM id FROM public.organisations WHERE id=NEW.organisation_id FOR UPDATE;
 member_role:=public.faip_organisation_role(NEW.organisation_id);
 IF member_role IS NULL OR member_role NOT IN('owner','admin','engineer') THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Engineering write permission required'; END IF;
 IF NOT EXISTS(
   SELECT 1 FROM public.operating_scenario_revisions r
   WHERE r.organisation_id=NEW.organisation_id AND r.scenario_id=NEW.scenario_id
     AND r.version=NEW.source_scenario_revision
     AND r.snapshot->'model_inputs'=NEW.input_snapshot
     AND r.snapshot->'input_sources'=NEW.input_provenance_snapshot
 ) THEN
  RAISE EXCEPTION USING ERRCODE='P0003',MESSAGE='Assessment snapshot must match its saved scenario revision';
 END IF;
 IF NEW.status<>'awaiting_scientific_authorization' OR NEW.created_by_user_id<>actor
   OR NEW.completed_at IS NOT NULL OR NEW.execution_metadata IS NOT NULL
   OR NEW.model_output_snapshot IS NOT NULL OR NEW.failure_code IS NOT NULL OR NEW.failure_message IS NOT NULL THEN
  RAISE EXCEPTION USING ERRCODE='P0003',MESSAGE='Only a prepared assessment may be created';
 END IF;
 NEW.created_at:=clock_timestamp();
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE FUNCTION public.faip_engineering_assessment_audit() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 INSERT INTO public.audit_events(scope,actor_user_id,organisation_id,action,target_type,target_id,metadata)
  VALUES('organisation',NEW.created_by_user_id,NEW.organisation_id,'engineering.assessment.prepared','engineering_assessment',NEW.id,jsonb_build_object('outcome','success'));
 RETURN NEW;
END $$;
--> statement-breakpoint
GRANT faip_org_policy TO CURRENT_USER;
GRANT CREATE ON SCHEMA public TO faip_org_policy;
ALTER FUNCTION public.faip_engineering_assessment_audit() OWNER TO faip_org_policy;
REVOKE CREATE ON SCHEMA public FROM faip_org_policy;
REVOKE faip_org_policy FROM CURRENT_USER;
REVOKE ALL ON FUNCTION public.faip_engineering_assessment_guard(),public.faip_engineering_assessment_audit() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.faip_engineering_assessment_guard() TO faip_runtime;
CREATE TRIGGER engineering_assessment_guard BEFORE INSERT OR UPDATE OR DELETE ON public.engineering_assessments FOR EACH ROW EXECUTE FUNCTION public.faip_engineering_assessment_guard();
CREATE TRIGGER engineering_assessment_audit AFTER INSERT ON public.engineering_assessments FOR EACH ROW EXECUTE FUNCTION public.faip_engineering_assessment_audit();
