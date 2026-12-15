ALTER TABLE public.users ADD COLUMN onboarding_required boolean NOT NULL DEFAULT false;
--> statement-breakpoint
ALTER TABLE public.users ALTER COLUMN onboarding_required SET DEFAULT true;
--> statement-breakpoint
GRANT UPDATE(discipline,job_title,company_name,onboarding_kind,onboarding_project_name,onboarding_project_id,onboarding_required) ON public.users TO faip_auth;
