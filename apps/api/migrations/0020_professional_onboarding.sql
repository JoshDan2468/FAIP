-- Additive profile fields. Existing accounts keep their onboarding status.
ALTER TABLE public.users ADD COLUMN country text NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE public.users ADD COLUMN experience_range text NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE public.users ADD COLUMN intended_use text NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE public.users ADD COLUMN professional_membership text NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE public.users ADD COLUMN profile_version integer NOT NULL DEFAULT 1;
--> statement-breakpoint
ALTER TABLE public.users ADD COLUMN profile_completed_at timestamptz;
--> statement-breakpoint
-- Directly provisioned legacy accounts retain access. Better Auth explicitly
-- marks new self-registered accounts as requiring onboarding.
ALTER TABLE public.users ALTER COLUMN onboarding_required SET DEFAULT false;
--> statement-breakpoint
ALTER TABLE public.users ADD CONSTRAINT users_professional_profile CHECK (length(country)<=100 AND length(professional_membership)<=500 AND experience_range IN ('','0-2','3-5','6-10','11-20','20+') AND intended_use IN ('','engineering','research','training','other') AND profile_version>0);
--> statement-breakpoint
GRANT UPDATE(country,experience_range,intended_use,professional_membership,profile_version,profile_completed_at) ON public.users TO faip_auth;
--> statement-breakpoint
-- Historical organisations remain explicitly unclassified and unverified.
ALTER TABLE public.organisations ADD COLUMN workspace_kind text NOT NULL DEFAULT 'legacy';
--> statement-breakpoint
ALTER TABLE public.organisations ADD COLUMN organisation_size text NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE public.organisations ADD COLUMN website text NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE public.organisations ADD COLUMN registration_number text NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE public.organisations ADD COLUMN email_domain text NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE public.organisations ADD COLUMN verification_status text NOT NULL DEFAULT 'not_requested';
--> statement-breakpoint
ALTER TABLE public.organisations ADD CONSTRAINT organisations_workspace_profile CHECK (workspace_kind IN ('legacy','personal','company') AND organisation_size IN ('','solo','2-10','11-50','51-200','201+') AND length(website)<=300 AND (website='' OR website ~ '^https://[^[:space:]]+$') AND length(registration_number)<=120 AND length(email_domain)<=253 AND (email_domain='' OR email_domain ~ '^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}$') AND verification_status IN ('not_applicable','not_requested','pending','verified','needs_information','rejected') AND (workspace_kind<>'personal' OR (industry='' AND country='' AND organisation_size='' AND website='' AND registration_number='' AND email_domain='' AND verification_status='not_applicable')) AND (workspace_kind<>'company' OR (length(btrim(industry))>=2 AND length(btrim(country))>=2 AND organisation_size<>'')));
--> statement-breakpoint
GRANT UPDATE(organisation_size,website,registration_number,email_domain) ON public.organisations TO faip_runtime;
--> statement-breakpoint
GRANT UPDATE(workspace_kind,organisation_size,website,registration_number,email_domain,verification_status) ON public.organisations TO faip_org_policy;
--> statement-breakpoint
-- A completed profile is required for tenant operations. Invitation acceptance
-- and the user's own workspace list remain available during onboarding.
GRANT faip_org_policy TO CURRENT_USER;
ALTER FUNCTION public.faip_organisation_role(uuid) OWNER TO CURRENT_USER;
CREATE OR REPLACE FUNCTION public.faip_organisation_role(p_org uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT m.role::text FROM public.organisation_memberships m JOIN public.users u ON u.id=m.user_id JOIN public.organisations o ON o.id=m.organisation_id
 WHERE m.organisation_id=p_org AND p_org=nullif(current_setting('app.organisation_id',true),'')::uuid
 AND m.user_id=nullif(current_setting('app.user_id',true),'')::uuid AND m.status='active' AND u.status='active' AND u.email_verified_at IS NOT NULL AND NOT u.onboarding_required AND o.status='active'
$$;
GRANT CREATE ON SCHEMA public TO faip_org_policy;
GRANT faip_org_policy TO CURRENT_USER;
ALTER FUNCTION public.faip_organisation_role(uuid) OWNER TO faip_org_policy;
REVOKE CREATE ON SCHEMA public FROM faip_org_policy;
REVOKE faip_org_policy FROM CURRENT_USER;
--> statement-breakpoint
GRANT faip_org_policy TO CURRENT_USER;
ALTER FUNCTION public.faip_create_organisation(text,text,text,text) OWNER TO CURRENT_USER;
CREATE OR REPLACE FUNCTION public.faip_create_organisation(p_name text,p_industry text,p_country text,p_description text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=nullif(current_setting('app.user_id',true),'')::uuid; result uuid;
BEGIN
 IF NOT EXISTS(SELECT FROM public.users WHERE id=actor AND status='active' AND email_verified_at IS NOT NULL AND NOT onboarding_required) THEN RAISE EXCEPTION USING ERRCODE='P0002',MESSAGE='ACCOUNT_UNAVAILABLE'; END IF;
 INSERT INTO public.organisations(name,industry,country,description,created_by_user_id) VALUES(p_name,p_industry,p_country,p_description,actor) RETURNING id INTO result;
 INSERT INTO public.organisation_memberships(organisation_id,user_id,role,status,accepted_at) VALUES(result,actor,'owner','active',clock_timestamp());
 PERFORM set_config('app.organisation_id',result::text,true);
 INSERT INTO public.audit_events(scope,actor_user_id,organisation_id,action,target_type,target_id) VALUES('organisation',actor,result,'organisation.created','organisation',result);
 RETURN result;
END $$;
GRANT CREATE ON SCHEMA public TO faip_org_policy;
GRANT faip_org_policy TO CURRENT_USER;
ALTER FUNCTION public.faip_create_organisation(text,text,text,text) OWNER TO faip_org_policy;
REVOKE CREATE ON SCHEMA public FROM faip_org_policy;
REVOKE faip_org_policy FROM CURRENT_USER;
--> statement-breakpoint
CREATE FUNCTION public.faip_create_workspace(p_name text,p_industry text,p_country text,p_kind text,p_size text,p_website text,p_registration text,p_domain text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE result uuid;
BEGIN
 IF p_kind NOT IN ('personal','company') THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='INVALID_WORKSPACE_KIND'; END IF;
 IF p_kind='company' AND (length(btrim(p_industry))<2 OR length(btrim(p_country))<2 OR p_size NOT IN ('solo','2-10','11-50','51-200','201+')) THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='COMPANY_DETAILS_REQUIRED'; END IF;
 IF p_kind='personal' AND (p_industry<>'' OR p_country<>'' OR p_size<>'' OR p_website<>'' OR p_registration<>'' OR p_domain<>'') THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='INVALID_PERSONAL_WORKSPACE'; END IF;
 result:=public.faip_create_organisation(p_name,p_industry,p_country,'');
 UPDATE public.organisations SET workspace_kind=p_kind,organisation_size=p_size,website=p_website,registration_number=p_registration,email_domain=p_domain,verification_status=CASE WHEN p_kind='personal' THEN 'not_applicable' ELSE 'not_requested' END WHERE id=result;
 RETURN result;
END $$;
--> statement-breakpoint
GRANT faip_org_policy TO CURRENT_USER;
GRANT CREATE ON SCHEMA public TO faip_org_policy;
--> statement-breakpoint
ALTER FUNCTION public.faip_create_workspace(text,text,text,text,text,text,text,text) OWNER TO faip_org_policy;
--> statement-breakpoint
REVOKE CREATE ON SCHEMA public FROM faip_org_policy;
REVOKE faip_org_policy FROM CURRENT_USER;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.faip_create_workspace(text,text,text,text,text,text,text,text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.faip_create_workspace(text,text,text,text,text,text,text,text) TO faip_runtime;
--> statement-breakpoint
CREATE FUNCTION public.faip_my_workspaces(p_limit integer,p_after uuid) RETURNS TABLE("id" uuid,"name" text,"industry" text,"country" text,"description" text,"status" text,"version" integer,"role" text,"workspaceKind" text,"organisationSize" text,"website" text,"registrationNumber" text,"emailDomain" text,"verificationStatus" text,"createdAt" timestamptz,"updatedAt" timestamptz) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT o.id,o.name,o.industry,o.country,o.description,o.status::text,o.version,m.role::text,o.workspace_kind,o.organisation_size,o.website,o.registration_number,o.email_domain,o.verification_status,o.created_at,o.updated_at
 FROM public.organisations o JOIN public.organisation_memberships m ON m.organisation_id=o.id JOIN public.users u ON u.id=m.user_id
 WHERE m.user_id=nullif(current_setting('app.user_id',true),'')::uuid AND m.status='active' AND u.status='active' AND u.email_verified_at IS NOT NULL AND o.status='active'
 AND (p_after IS NULL OR o.id>p_after) ORDER BY o.id LIMIT least(101,greatest(1,p_limit))
$$;
--> statement-breakpoint
GRANT faip_org_policy TO CURRENT_USER;
GRANT CREATE ON SCHEMA public TO faip_org_policy;
--> statement-breakpoint
ALTER FUNCTION public.faip_my_workspaces(integer,uuid) OWNER TO faip_org_policy;
--> statement-breakpoint
REVOKE CREATE ON SCHEMA public FROM faip_org_policy;
REVOKE faip_org_policy FROM CURRENT_USER;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.faip_my_workspaces(integer,uuid) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.faip_my_workspaces(integer,uuid) TO faip_runtime;
--> statement-breakpoint
CREATE FUNCTION public.faip_leave_organisation(p_org uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=nullif(current_setting('app.user_id',true),'')::uuid; current_member public.organisation_memberships;
BEGIN
 PERFORM 1 FROM public.organisations WHERE id=p_org AND status='active' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0002',MESSAGE='ORGANISATION_NOT_FOUND'; END IF;
 SELECT * INTO current_member FROM public.organisation_memberships WHERE organisation_id=p_org AND user_id=actor AND status='active' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0002',MESSAGE='ORGANISATION_NOT_FOUND'; END IF;
 IF current_member.role='owner' AND NOT EXISTS(SELECT FROM public.organisation_memberships WHERE organisation_id=p_org AND id<>current_member.id AND role='owner' AND status='active') THEN
  RAISE EXCEPTION USING ERRCODE='P0003',MESSAGE='LAST_OWNER';
 END IF;
 PERFORM set_config('app.organisation_id',p_org::text,true);
 UPDATE public.organisation_memberships SET status='removed' WHERE id=current_member.id;
 INSERT INTO public.audit_events(scope,actor_user_id,organisation_id,action,target_type,target_id) VALUES('organisation',actor,p_org,'member.left','membership',current_member.id);
END $$;
--> statement-breakpoint
GRANT faip_org_policy TO CURRENT_USER;
GRANT CREATE ON SCHEMA public TO faip_org_policy;
--> statement-breakpoint
ALTER FUNCTION public.faip_leave_organisation(uuid) OWNER TO faip_org_policy;
--> statement-breakpoint
REVOKE CREATE ON SCHEMA public FROM faip_org_policy;
REVOKE faip_org_policy FROM CURRENT_USER;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.faip_leave_organisation(uuid) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.faip_leave_organisation(uuid) TO faip_runtime;
