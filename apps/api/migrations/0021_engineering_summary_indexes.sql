CREATE INDEX "engineering_projects_recent_active" ON public.engineering_projects USING btree (organisation_id, updated_at DESC, id DESC) WHERE deleted_at IS NULL;
--> statement-breakpoint
CREATE INDEX "pipeline_assets_recent_active" ON public.pipeline_assets USING btree (organisation_id, updated_at DESC, id DESC) WHERE deleted_at IS NULL;