CREATE TABLE "pipeline_asset_revisions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"record_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"action" text NOT NULL,
	"snapshot" jsonb NOT NULL,
	"changed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"changed_by_user_id" uuid NOT NULL,
	CONSTRAINT "asset_revision_version" UNIQUE("record_id","version"),
	CONSTRAINT "asset_revision_valid" CHECK ("pipeline_asset_revisions"."version">0 AND "pipeline_asset_revisions"."action" IN ('created','updated','deleted'))
);
--> statement-breakpoint
CREATE TABLE "engineering_projects" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_by_user_id" uuid NOT NULL,
	"updated_by_user_id" uuid NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"status" text NOT NULL,
	CONSTRAINT "engineering_project_tenant_id" UNIQUE("organisation_id","id"),
	CONSTRAINT "engineering_project_valid" CHECK (length(btrim("engineering_projects"."name")) BETWEEN 1 AND 200 AND length("engineering_projects"."description")<=2000 AND "engineering_projects"."status" IN ('draft','active','archived') AND "engineering_projects"."version">0)
);
--> statement-breakpoint
CREATE TABLE "pipeline_assets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_by_user_id" uuid NOT NULL,
	"updated_by_user_id" uuid NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"project_id" uuid NOT NULL,
	"identifier" text NOT NULL,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"asset_type" text NOT NULL,
	"status" text NOT NULL,
	"material" text NOT NULL,
	"insulation" text DEFAULT '' NOT NULL,
	"length_m" double precision NOT NULL,
	"outer_diameter_mm" double precision NOT NULL,
	"wall_thickness_mm" double precision NOT NULL,
	"design_pressure_barg" double precision NOT NULL,
	"design_temperature_c" double precision NOT NULL,
	"water_depth_m" double precision NOT NULL,
	CONSTRAINT "pipeline_asset_tenant_id" UNIQUE("organisation_id","id"),
	CONSTRAINT "pipeline_asset_identifier" UNIQUE("organisation_id","identifier"),
	CONSTRAINT "pipeline_asset_valid" CHECK (length("pipeline_assets"."identifier") BETWEEN 1 AND 80 AND "pipeline_assets"."identifier" ~ '^[A-Z0-9][A-Z0-9._/-]*$' AND length(btrim("pipeline_assets"."name")) BETWEEN 1 AND 200 AND length("pipeline_assets"."description")<=2000 AND length(btrim("pipeline_assets"."material")) BETWEEN 1 AND 200 AND length("pipeline_assets"."insulation")<=200 AND "pipeline_assets"."asset_type" IN ('flowline','export_pipeline','riser','jumper') AND "pipeline_assets"."status" IN ('draft','active','retired') AND "pipeline_assets"."version">0),
	CONSTRAINT "pipeline_asset_dimensions" CHECK ("pipeline_assets"."length_m">0 AND "pipeline_assets"."length_m"<=9007199254740991 AND "pipeline_assets"."outer_diameter_mm">0 AND "pipeline_assets"."outer_diameter_mm"<=9007199254740991 AND "pipeline_assets"."wall_thickness_mm">0 AND "pipeline_assets"."wall_thickness_mm"*2<"pipeline_assets"."outer_diameter_mm" AND "pipeline_assets"."design_pressure_barg">0 AND "pipeline_assets"."design_pressure_barg"<=9007199254740991 AND "pipeline_assets"."design_temperature_c">=-273.15 AND "pipeline_assets"."design_temperature_c"<=9007199254740991 AND "pipeline_assets"."water_depth_m">=0 AND "pipeline_assets"."water_depth_m"<=9007199254740991)
);
--> statement-breakpoint
CREATE TABLE "engineering_project_revisions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organisation_id" uuid NOT NULL,
	"record_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"action" text NOT NULL,
	"snapshot" jsonb NOT NULL,
	"changed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"changed_by_user_id" uuid NOT NULL,
	CONSTRAINT "project_revision_version" UNIQUE("record_id","version"),
	CONSTRAINT "project_revision_valid" CHECK ("engineering_project_revisions"."version">0 AND "engineering_project_revisions"."action" IN ('created','updated','deleted'))
);
--> statement-breakpoint
ALTER TABLE "pipeline_asset_revisions" ADD CONSTRAINT "pipeline_asset_revisions_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pipeline_asset_revisions" ADD CONSTRAINT "pipeline_asset_revisions_changed_by_user_id_users_id_fk" FOREIGN KEY ("changed_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pipeline_asset_revisions" ADD CONSTRAINT "asset_revision_tenant" FOREIGN KEY ("organisation_id","record_id") REFERENCES "public"."pipeline_assets"("organisation_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "engineering_projects" ADD CONSTRAINT "engineering_projects_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "engineering_projects" ADD CONSTRAINT "engineering_projects_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "engineering_projects" ADD CONSTRAINT "engineering_projects_updated_by_user_id_users_id_fk" FOREIGN KEY ("updated_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pipeline_assets" ADD CONSTRAINT "pipeline_assets_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pipeline_assets" ADD CONSTRAINT "pipeline_assets_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pipeline_assets" ADD CONSTRAINT "pipeline_assets_updated_by_user_id_users_id_fk" FOREIGN KEY ("updated_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pipeline_assets" ADD CONSTRAINT "pipeline_asset_project_tenant" FOREIGN KEY ("organisation_id","project_id") REFERENCES "public"."engineering_projects"("organisation_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "engineering_project_revisions" ADD CONSTRAINT "engineering_project_revisions_organisation_id_organisations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."organisations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "engineering_project_revisions" ADD CONSTRAINT "engineering_project_revisions_changed_by_user_id_users_id_fk" FOREIGN KEY ("changed_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "engineering_project_revisions" ADD CONSTRAINT "project_revision_tenant" FOREIGN KEY ("organisation_id","record_id") REFERENCES "public"."engineering_projects"("organisation_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "engineering_projects_tenant" ON "engineering_projects" USING btree ("organisation_id","id");--> statement-breakpoint
CREATE INDEX "pipeline_assets_project" ON "pipeline_assets" USING btree ("organisation_id","project_id","id");
--> statement-breakpoint
ALTER TABLE public.engineering_projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.engineering_projects FORCE ROW LEVEL SECURITY;
ALTER TABLE public.pipeline_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pipeline_assets FORCE ROW LEVEL SECURITY;
ALTER TABLE public.engineering_project_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.engineering_project_revisions FORCE ROW LEVEL SECURITY;
ALTER TABLE public.pipeline_asset_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pipeline_asset_revisions FORCE ROW LEVEL SECURITY;

GRANT SELECT,INSERT,UPDATE ON public.engineering_projects,public.pipeline_assets TO faip_runtime;
GRANT SELECT ON public.engineering_project_revisions,public.pipeline_asset_revisions TO faip_runtime;
GRANT INSERT ON public.engineering_project_revisions,public.pipeline_asset_revisions TO faip_org_policy;
REVOKE DELETE ON public.engineering_projects,public.pipeline_assets FROM faip_runtime;
CREATE POLICY engineering_projects_read ON public.engineering_projects FOR SELECT TO faip_runtime USING(public.faip_organisation_role(organisation_id) IS NOT NULL);
CREATE POLICY engineering_projects_create ON public.engineering_projects FOR INSERT TO faip_runtime WITH CHECK(public.faip_organisation_role(organisation_id) IN ('owner','admin','engineer'));
CREATE POLICY engineering_projects_update ON public.engineering_projects FOR UPDATE TO faip_runtime USING(public.faip_organisation_role(organisation_id) IN ('owner','admin','engineer')) WITH CHECK(public.faip_organisation_role(organisation_id) IN ('owner','admin','engineer'));
CREATE POLICY pipeline_assets_read ON public.pipeline_assets FOR SELECT TO faip_runtime USING(public.faip_organisation_role(organisation_id) IS NOT NULL);
CREATE POLICY pipeline_assets_create ON public.pipeline_assets FOR INSERT TO faip_runtime WITH CHECK(public.faip_organisation_role(organisation_id) IN ('owner','admin','engineer'));
CREATE POLICY pipeline_assets_update ON public.pipeline_assets FOR UPDATE TO faip_runtime USING(public.faip_organisation_role(organisation_id) IN ('owner','admin','engineer')) WITH CHECK(public.faip_organisation_role(organisation_id) IN ('owner','admin','engineer'));
CREATE POLICY project_revisions_read ON public.engineering_project_revisions FOR SELECT TO faip_runtime USING(public.faip_organisation_role(organisation_id) IS NOT NULL);
CREATE POLICY asset_revisions_read ON public.pipeline_asset_revisions FOR SELECT TO faip_runtime USING(public.faip_organisation_role(organisation_id) IS NOT NULL);
CREATE POLICY project_revisions_append ON public.engineering_project_revisions FOR INSERT TO faip_org_policy WITH CHECK(public.faip_organisation_role(organisation_id) IN ('owner','admin','engineer'));
CREATE POLICY asset_revisions_append ON public.pipeline_asset_revisions FOR INSERT TO faip_org_policy WITH CHECK(public.faip_organisation_role(organisation_id) IN ('owner','admin','engineer'));
--> statement-breakpoint
-- Every writer, including direct runtime SQL, must preserve tenant/creation identity
-- and advance the optimistic version. Deleted records remain immutable.
CREATE FUNCTION public.faip_engineering_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
DECLARE actor uuid:=nullif(current_setting('app.user_id',true),'')::uuid; member_role text;
BEGIN
 PERFORM id FROM public.organisations WHERE id=NEW.organisation_id FOR UPDATE;
 member_role:=public.faip_organisation_role(NEW.organisation_id);
 IF member_role IS NULL OR member_role NOT IN ('owner','admin','engineer') THEN
  RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Engineering write permission required';
 END IF;
 -- Same lock order as organisation membership changes and the API. Serialises
 -- project deletion with asset creation and permission changes.
 IF TG_OP='INSERT' THEN
  IF NEW.deleted_at IS NOT NULL OR NEW.version<>1 THEN RAISE EXCEPTION USING ERRCODE='P0003',MESSAGE='Invalid initial engineering state'; END IF;
  NEW.created_at:=clock_timestamp(); NEW.updated_at:=NEW.created_at;
  NEW.created_by_user_id:=actor; NEW.updated_by_user_id:=actor;
 ELSE
  IF OLD.deleted_at IS NOT NULL OR NEW.id<>OLD.id OR NEW.organisation_id<>OLD.organisation_id
    OR NEW.created_at<>OLD.created_at OR NEW.created_by_user_id<>OLD.created_by_user_id OR NEW.version<>OLD.version+1 THEN
   RAISE EXCEPTION USING ERRCODE='P0003',MESSAGE='Immutable identity or stale engineering revision';
  END IF;
  IF NEW.deleted_at IS NOT NULL AND member_role NOT IN ('owner','admin') THEN
   RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Owner or administrator required for deletion';
  END IF;
  NEW.updated_at:=clock_timestamp(); NEW.updated_by_user_id:=actor;
 END IF;
 IF TG_TABLE_NAME='pipeline_assets' THEN
  PERFORM id FROM public.engineering_projects WHERE organisation_id=NEW.organisation_id AND id=NEW.project_id AND deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0002',MESSAGE='Project unavailable'; END IF;
 ELSIF NEW.deleted_at IS NOT NULL THEN
  IF EXISTS(SELECT FROM public.pipeline_assets WHERE organisation_id=NEW.organisation_id AND project_id=NEW.id AND deleted_at IS NULL) THEN
   RAISE EXCEPTION USING ERRCODE='P0003',MESSAGE='Delete or move project assets first';
  END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER engineering_project_guard BEFORE INSERT OR UPDATE ON public.engineering_projects FOR EACH ROW EXECUTE FUNCTION public.faip_engineering_guard();
CREATE TRIGGER pipeline_asset_guard BEFORE INSERT OR UPDATE ON public.pipeline_assets FOR EACH ROW EXECUTE FUNCTION public.faip_engineering_guard();
--> statement-breakpoint
-- Trigger-owned history and audit receipts commit or roll back with the record.
CREATE FUNCTION public.faip_engineering_revision() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE operation text:=CASE WHEN TG_OP='INSERT' THEN 'created' WHEN NEW.deleted_at IS NOT NULL THEN 'deleted' ELSE 'updated' END;
BEGIN
 IF TG_TABLE_NAME='engineering_projects' THEN
  INSERT INTO public.engineering_project_revisions(organisation_id,record_id,version,action,snapshot,changed_at,changed_by_user_id)
   VALUES(NEW.organisation_id,NEW.id,NEW.version,operation,to_jsonb(NEW),NEW.updated_at,NEW.updated_by_user_id);
 ELSE
  INSERT INTO public.pipeline_asset_revisions(organisation_id,record_id,version,action,snapshot,changed_at,changed_by_user_id)
   VALUES(NEW.organisation_id,NEW.id,NEW.version,operation,to_jsonb(NEW),NEW.updated_at,NEW.updated_by_user_id);
 END IF;
 INSERT INTO public.audit_events(scope,actor_user_id,organisation_id,action,target_type,target_id,metadata)
  VALUES('organisation',NEW.updated_by_user_id,NEW.organisation_id,
   CASE WHEN TG_TABLE_NAME='engineering_projects' THEN 'engineering.project.' ELSE 'engineering.asset.' END || operation,
   CASE WHEN TG_TABLE_NAME='engineering_projects' THEN 'engineering_project' ELSE 'pipeline_asset' END,NEW.id,'{"outcome":"success"}');
 RETURN NEW;
END $$;
GRANT faip_org_policy TO CURRENT_USER;
GRANT CREATE ON SCHEMA public TO faip_org_policy;
ALTER FUNCTION public.faip_engineering_revision() OWNER TO faip_org_policy;
REVOKE CREATE ON SCHEMA public FROM faip_org_policy;
REVOKE faip_org_policy FROM CURRENT_USER;
REVOKE ALL ON FUNCTION public.faip_engineering_revision(),public.faip_engineering_guard() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.faip_engineering_guard() TO faip_runtime;
CREATE TRIGGER engineering_project_revision AFTER INSERT OR UPDATE ON public.engineering_projects FOR EACH ROW EXECUTE FUNCTION public.faip_engineering_revision();
CREATE TRIGGER pipeline_asset_revision AFTER INSERT OR UPDATE ON public.pipeline_assets FOR EACH ROW EXECUTE FUNCTION public.faip_engineering_revision();
