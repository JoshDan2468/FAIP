ALTER TABLE public.users ADD COLUMN discipline text NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE public.users ADD COLUMN job_title text NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE public.users ADD COLUMN company_name text NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE public.users ADD COLUMN onboarding_kind text NOT NULL DEFAULT 'individual';
--> statement-breakpoint
ALTER TABLE public.users ADD COLUMN onboarding_project_name text NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE public.users ADD COLUMN onboarding_project_id uuid;
--> statement-breakpoint
ALTER TABLE public.users ADD CONSTRAINT users_registration_profile CHECK (length(discipline)<=100 AND length(job_title)<=120 AND length(company_name)<=200 AND length(onboarding_project_name)<=200 AND onboarding_kind IN ('individual','new-company','existing-project'));
