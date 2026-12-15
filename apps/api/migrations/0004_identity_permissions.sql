-- Custom SQL migration file, put your code below! --
-- Existing user UUIDs, membership FKs and tenant policies are preserved.
UPDATE users SET email_verified = (email_verified_at IS NOT NULL);
--> statement-breakpoint
CREATE FUNCTION faip_sync_email_verification() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
  IF TG_OP='INSERT' THEN
    IF NEW.email_verified_at IS NOT NULL THEN NEW.email_verified=true;
    ELSIF NEW.email_verified THEN NEW.email_verified_at=clock_timestamp(); END IF;
  ELSIF NEW.email_verified IS DISTINCT FROM OLD.email_verified THEN
    NEW.email_verified_at=CASE WHEN NEW.email_verified THEN clock_timestamp() ELSE NULL END;
  ELSIF NEW.email_verified_at IS DISTINCT FROM OLD.email_verified_at THEN
    NEW.email_verified=(NEW.email_verified_at IS NOT NULL);
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER users_verification_sync BEFORE INSERT OR UPDATE ON users FOR EACH ROW EXECUTE FUNCTION faip_sync_email_verification();
--> statement-breakpoint
REVOKE ALL ON FUNCTION faip_sync_email_verification() FROM PUBLIC;
--> statement-breakpoint
DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='faip_auth') THEN
    CREATE ROLE faip_auth NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
  END IF;
  IF EXISTS (SELECT FROM pg_roles WHERE rolname='faip_auth' AND (rolsuper OR rolbypassrls OR rolcreatedb OR rolcreaterole OR rolcanlogin)) THEN RAISE EXCEPTION 'Unsafe existing identity role'; END IF;
END $$;
--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO faip_auth;
REVOKE ALL ON auth_sessions,auth_accounts,auth_verifications,auth_rate_limits,platform_administrators FROM PUBLIC,faip_runtime;
GRANT SELECT ON users TO faip_auth;
-- Drizzle emits DEFAULT for all mapped columns on INSERT, so table INSERT
-- is required. The create policy still forces a nonprivileged active identity.
GRANT INSERT ON users TO faip_auth;
GRANT UPDATE (display_name,email,email_verified,image,persona,updated_at) ON users TO faip_auth;
GRANT SELECT,INSERT,UPDATE,DELETE ON auth_sessions,auth_accounts,auth_verifications,auth_rate_limits TO faip_auth;
GRANT INSERT ON audit_events TO faip_auth;
GRANT SELECT ON platform_administrators TO faip_runtime;
--> statement-breakpoint
-- Identity lookup necessarily spans users but has no tenant data permissions.
CREATE POLICY identity_user_read ON users FOR SELECT TO faip_auth USING (true);
CREATE POLICY identity_user_create ON users FOR INSERT TO faip_auth WITH CHECK (status='active' AND NOT email_verified AND email_verified_at IS NULL);
CREATE POLICY identity_user_update ON users FOR UPDATE TO faip_auth USING (true) WITH CHECK (true);
--> statement-breakpoint
ALTER TABLE auth_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE auth_sessions FORCE ROW LEVEL SECURITY;
ALTER TABLE auth_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE auth_accounts FORCE ROW LEVEL SECURITY;
ALTER TABLE auth_verifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE auth_verifications FORCE ROW LEVEL SECURITY;
ALTER TABLE auth_rate_limits ENABLE ROW LEVEL SECURITY;
ALTER TABLE auth_rate_limits FORCE ROW LEVEL SECURITY;
ALTER TABLE platform_administrators ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform_administrators FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY identity_sessions ON auth_sessions TO faip_auth USING (true) WITH CHECK (true);
CREATE POLICY identity_accounts ON auth_accounts TO faip_auth USING (true) WITH CHECK (true);
CREATE POLICY identity_verifications ON auth_verifications TO faip_auth USING (true) WITH CHECK (true);
CREATE POLICY identity_limits ON auth_rate_limits TO faip_auth USING (true) WITH CHECK (true);
CREATE POLICY administrator_self ON platform_administrators FOR SELECT TO faip_runtime USING (user_id=nullif(current_setting('app.user_id',true),'')::uuid);
CREATE POLICY identity_events ON audit_events FOR INSERT TO faip_auth WITH CHECK (scope='platform' AND organisation_id IS NULL AND action LIKE 'auth.%');
