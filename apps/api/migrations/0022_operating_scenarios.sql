CREATE TABLE "operating_scenario_revisions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"scenario_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"action" text NOT NULL,
	"snapshot" jsonb NOT NULL,
	"changed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"changed_by_user_id" uuid NOT NULL,
	CONSTRAINT "operating_scenario_revision_version" UNIQUE("scenario_id","version"),
	CONSTRAINT "operating_scenario_revision_valid" CHECK ("operating_scenario_revisions"."version">0 AND "operating_scenario_revisions"."action" IN ('created','updated') AND jsonb_typeof("operating_scenario_revisions"."snapshot")='object')
);
--> statement-breakpoint
CREATE TABLE "operating_scenarios" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"asset_id" uuid NOT NULL,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"model_inputs" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"input_sources" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_by_user_id" uuid NOT NULL,
	"updated_by_user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "operating_scenario_tenant_id" UNIQUE("organisation_id","id"),
	CONSTRAINT "operating_scenario_valid" CHECK (length(btrim("operating_scenarios"."name")) BETWEEN 1 AND 160 AND length("operating_scenarios"."description")<=2000 AND "operating_scenarios"."status"='draft' AND "operating_scenarios"."version">0 AND jsonb_typeof("operating_scenarios"."model_inputs")='object' AND jsonb_typeof("operating_scenarios"."input_sources")='object')
);
--> statement-breakpoint
ALTER TABLE "operating_scenario_revisions" ADD CONSTRAINT "operating_scenario_revisions_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "operating_scenario_revisions" ADD CONSTRAINT "operating_scenario_revisions_changed_by_user_id_users_id_fk" FOREIGN KEY ("changed_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "operating_scenario_revisions" ADD CONSTRAINT "operating_scenario_revision_tenant" FOREIGN KEY ("organisation_id","scenario_id") REFERENCES "public"."operating_scenarios"("organisation_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "operating_scenarios" ADD CONSTRAINT "operating_scenarios_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "operating_scenarios" ADD CONSTRAINT "operating_scenarios_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "operating_scenarios" ADD CONSTRAINT "operating_scenarios_updated_by_user_id_users_id_fk" FOREIGN KEY ("updated_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "operating_scenarios" ADD CONSTRAINT "operating_scenario_asset_tenant" FOREIGN KEY ("organisation_id","asset_id") REFERENCES "public"."pipeline_assets"("organisation_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "operating_scenarios_asset_cursor" ON "operating_scenarios" USING btree ("organisation_id","asset_id","id");
--> statement-breakpoint
-- Keep raw model drafts shape-checked even if a future runtime write bypasses the HTTP parser.
CREATE FUNCTION public.faip_scenario_payload_valid(p_inputs jsonb,p_sources jsonb) RETURNS boolean
LANGUAGE plpgsql IMMUTABLE SET search_path=pg_catalog AS $$
DECLARE item record;
BEGIN
 IF jsonb_typeof(p_inputs)<>'object' OR jsonb_typeof(p_sources)<>'object' THEN RETURN false; END IF;
 FOR item IN SELECT key,value FROM jsonb_each(p_inputs) LOOP
  IF item.key NOT IN('T_inlet','P_inlet','Q_gas','Q_oil','Q_water','D_pipe','T_seawater','gas_gravity','oil_API','salinity','H2S','CO2','wax_content','asphaltene_index','insulation','chemical_injection','age_days','shutdown_time') OR jsonb_typeof(item.value)<>'number' THEN RETURN false; END IF;
  IF item.key='insulation' AND (item.value #>> '{}')::numeric<>trunc((item.value #>> '{}')::numeric) THEN RETURN false; END IF;
 END LOOP;
 FOR item IN SELECT key,value FROM jsonb_each(p_sources) LOOP
  IF item.key NOT IN('T_inlet','P_inlet','Q_gas','Q_oil','Q_water','D_pipe','T_seawater','gas_gravity','oil_API','salinity','H2S','CO2','wax_content','asphaltene_index','insulation','chemical_injection','age_days','shutdown_time') OR jsonb_typeof(item.value)<>'string' OR length(btrim(item.value #>> '{}')) NOT BETWEEN 1 AND 500 THEN RETURN false; END IF;
 END LOOP;
 RETURN true;
END $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.faip_scenario_payload_valid(jsonb,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.faip_scenario_payload_valid(jsonb,jsonb) TO faip_runtime;
ALTER TABLE public.operating_scenarios ADD CONSTRAINT operating_scenario_payload_valid CHECK(public.faip_scenario_payload_valid(model_inputs,input_sources));
--> statement-breakpoint
ALTER TABLE public.operating_scenarios ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.operating_scenarios FORCE ROW LEVEL SECURITY;
ALTER TABLE public.operating_scenario_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.operating_scenario_revisions FORCE ROW LEVEL SECURITY;
GRANT SELECT,INSERT,UPDATE ON public.operating_scenarios TO faip_runtime;
GRANT SELECT ON public.operating_scenario_revisions TO faip_runtime;
GRANT INSERT ON public.operating_scenario_revisions TO faip_org_policy;
CREATE POLICY operating_scenarios_read ON public.operating_scenarios FOR SELECT TO faip_runtime USING(public.faip_organisation_role(organisation_id) IS NOT NULL);
CREATE POLICY operating_scenarios_create ON public.operating_scenarios FOR INSERT TO faip_runtime WITH CHECK(public.faip_organisation_role(organisation_id) IN('owner','admin','engineer'));
CREATE POLICY operating_scenarios_update ON public.operating_scenarios FOR UPDATE TO faip_runtime USING(public.faip_organisation_role(organisation_id) IN('owner','admin','engineer')) WITH CHECK(public.faip_organisation_role(organisation_id) IN('owner','admin','engineer'));
CREATE POLICY operating_scenario_revisions_read ON public.operating_scenario_revisions FOR SELECT TO faip_runtime USING(public.faip_organisation_role(organisation_id) IS NOT NULL);
CREATE POLICY operating_scenario_revisions_append ON public.operating_scenario_revisions FOR INSERT TO faip_org_policy WITH CHECK(public.faip_organisation_role(organisation_id) IN('owner','admin','engineer'));
--> statement-breakpoint
CREATE FUNCTION public.faip_operating_scenario_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
DECLARE actor uuid:=nullif(current_setting('app.user_id',true),'')::uuid; member_role text;
BEGIN
 IF actor IS NULL THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Engineering write permission required'; END IF;
 PERFORM id FROM public.organisations WHERE id=NEW.organisation_id FOR UPDATE;
 member_role:=public.faip_organisation_role(NEW.organisation_id);
 IF member_role IS NULL OR member_role NOT IN('owner','admin','engineer') THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Engineering write permission required'; END IF;
 IF TG_OP='INSERT' THEN
  IF NEW.status<>'draft' OR NEW.version<>1 THEN RAISE EXCEPTION USING ERRCODE='P0003',MESSAGE='Invalid initial scenario state'; END IF;
  NEW.created_at:=clock_timestamp(); NEW.updated_at:=NEW.created_at;
  NEW.created_by_user_id:=actor; NEW.updated_by_user_id:=actor;
 ELSE
  IF NEW.id<>OLD.id OR NEW.organisation_id<>OLD.organisation_id OR NEW.asset_id<>OLD.asset_id
    OR NEW.created_at<>OLD.created_at OR NEW.created_by_user_id<>OLD.created_by_user_id
    OR NEW.version<>OLD.version+1 OR OLD.status<>'draft' THEN
   RAISE EXCEPTION USING ERRCODE='P0003',MESSAGE='Immutable identity or stale scenario revision';
  END IF;
  NEW.updated_at:=clock_timestamp(); NEW.updated_by_user_id:=actor;
 END IF;
 PERFORM id FROM public.pipeline_assets WHERE organisation_id=NEW.organisation_id AND id=NEW.asset_id AND deleted_at IS NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0002',MESSAGE='Pipeline asset unavailable'; END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
CREATE FUNCTION public.faip_operating_scenario_revision() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE operation text:=CASE WHEN TG_OP='INSERT' THEN 'created' ELSE 'updated' END;
BEGIN
 INSERT INTO public.operating_scenario_revisions(organisation_id,scenario_id,version,action,snapshot,changed_at,changed_by_user_id)
  VALUES(NEW.organisation_id,NEW.id,NEW.version,operation,to_jsonb(NEW),NEW.updated_at,NEW.updated_by_user_id);
 INSERT INTO public.audit_events(scope,actor_user_id,organisation_id,action,target_type,target_id,metadata)
  VALUES('organisation',NEW.updated_by_user_id,NEW.organisation_id,'engineering.scenario.'||operation,'operating_scenario',NEW.id,jsonb_build_object('outcome','success'));
 RETURN NEW;
END $$;
--> statement-breakpoint
GRANT faip_org_policy TO CURRENT_USER;
GRANT CREATE ON SCHEMA public TO faip_org_policy;
ALTER FUNCTION public.faip_operating_scenario_revision() OWNER TO faip_org_policy;
REVOKE CREATE ON SCHEMA public FROM faip_org_policy;
REVOKE faip_org_policy FROM CURRENT_USER;
REVOKE ALL ON FUNCTION public.faip_operating_scenario_revision(),public.faip_operating_scenario_guard() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.faip_operating_scenario_guard() TO faip_runtime;
CREATE TRIGGER operating_scenario_guard BEFORE INSERT OR UPDATE ON public.operating_scenarios FOR EACH ROW EXECUTE FUNCTION public.faip_operating_scenario_guard();
CREATE TRIGGER operating_scenario_revision AFTER INSERT OR UPDATE ON public.operating_scenarios FOR EACH ROW EXECUTE FUNCTION public.faip_operating_scenario_revision();
