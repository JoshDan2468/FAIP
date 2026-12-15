ALTER TABLE public.auth_two_factors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auth_two_factors FORCE ROW LEVEL SECURITY;
ALTER TABLE public.auth_mfa_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auth_mfa_sessions FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.auth_two_factors,public.auth_mfa_sessions FROM PUBLIC,faip_runtime;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.auth_two_factors,public.auth_mfa_sessions TO faip_auth;
GRANT UPDATE(two_factor_enabled) ON public.users TO faip_auth;
ALTER POLICY identity_user_create ON public.users WITH CHECK(status='active' AND NOT email_verified AND email_verified_at IS NULL AND NOT two_factor_enabled);
CREATE POLICY identity_factors ON public.auth_two_factors TO faip_auth USING(true) WITH CHECK(true);
CREATE POLICY identity_mfa_sessions ON public.auth_mfa_sessions TO faip_auth USING(true) WITH CHECK(true);
GRANT SELECT ON public.auth_mfa_sessions TO faip_runtime;
CREATE POLICY own_mfa_evidence ON public.auth_mfa_sessions FOR SELECT TO faip_runtime USING(user_id=nullif(current_setting('app.user_id',true),'')::uuid AND session_id::text=current_setting('app.session_id',true));
GRANT SELECT(two_factor_enabled) ON public.users TO faip_reporting;
GRANT SELECT(session_id,user_id,verified_at,method) ON public.auth_mfa_sessions TO faip_reporting;
GRANT SELECT(id,user_id,created_at,expires_at) ON public.auth_sessions TO faip_reporting;
GRANT SELECT(user_id,verified) ON public.auth_two_factors TO faip_reporting;
CREATE POLICY reporting_mfa_evidence ON public.auth_mfa_sessions FOR SELECT TO faip_reporting USING(true);
CREATE POLICY reporting_session_freshness ON public.auth_sessions FOR SELECT TO faip_reporting USING(true);
CREATE POLICY reporting_factor_status ON public.auth_two_factors FOR SELECT TO faip_reporting USING(true);
--> statement-breakpoint
-- A valid grant never substitutes for the current session's second factor.
-- The reporter helper is owned by faip_reporting. Temporarily move ownership
-- to the migration principal so Neon can replace it without broadening the
-- reporting role's memberships or runtime permissions.
GRANT faip_reporting TO CURRENT_USER;
ALTER FUNCTION public.faip_require_reporter() OWNER TO CURRENT_USER;
CREATE OR REPLACE FUNCTION public.faip_require_reporter() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.users u JOIN public.platform_administrators g ON g.user_id=u.id
 JOIN public.auth_sessions s ON s.user_id=u.id AND s.id::text=current_setting('app.session_id',true)
 JOIN public.auth_mfa_sessions p ON p.session_id=s.id AND p.user_id=u.id
 JOIN public.auth_two_factors t ON t.user_id=u.id AND t.verified
 WHERE u.id=nullif(current_setting('app.user_id',true),'')::uuid AND u.status='active' AND u.email_verified_at IS NOT NULL
 AND u.two_factor_enabled AND g.revoked_at IS NULL AND s.expires_at>clock_timestamp()
 AND s.created_at<=clock_timestamp() AND s.created_at>=clock_timestamp()-interval '5 minutes'
 AND p.verified_at<=clock_timestamp() AND p.verified_at>=clock_timestamp()-interval '5 minutes')
 THEN RAISE EXCEPTION 'Verified platform session required' USING ERRCODE='42501'; END IF;
END $$;
GRANT CREATE ON SCHEMA public TO faip_reporting;
GRANT faip_reporting TO CURRENT_USER;
ALTER FUNCTION public.faip_require_reporter() OWNER TO faip_reporting;
REVOKE CREATE ON SCHEMA public FROM faip_reporting;
REVOKE faip_reporting FROM CURRENT_USER;
REVOKE ALL ON FUNCTION public.faip_require_reporter() FROM PUBLIC;
