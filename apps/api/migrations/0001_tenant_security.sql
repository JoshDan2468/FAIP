-- Custom SQL migration file, put your code below! --
-- Hand-reviewed security migration: keep separate from generated table DDL.
-- Migration owner is never the runtime identity. This role cannot log in.
DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'faip_runtime') THEN
    CREATE ROLE faip_runtime NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
  END IF;
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'faip_runtime' AND (rolsuper OR rolbypassrls OR rolcreatedb OR rolcreaterole OR rolcanlogin)) THEN
    RAISE EXCEPTION 'Existing faip_runtime has unsafe attributes';
  END IF;
END $$;
--> statement-breakpoint
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO faip_runtime;
--> statement-breakpoint
REVOKE ALL ON users, organisations, organisation_memberships, organisation_invitations, audit_events FROM PUBLIC, faip_runtime;
--> statement-breakpoint
GRANT SELECT ON users, organisations, organisation_memberships TO faip_runtime;
--> statement-breakpoint
-- No credential digest is readable by the application role.
GRANT SELECT (id, organisation_id, email, invited_by_user_id, role, status, expires_at, accepted_at, accepted_by_user_id, created_at, updated_at) ON organisation_invitations TO faip_runtime;
--> statement-breakpoint
GRANT SELECT, INSERT ON audit_events TO faip_runtime;
--> statement-breakpoint
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE users FORCE ROW LEVEL SECURITY;
ALTER TABLE organisations ENABLE ROW LEVEL SECURITY;
ALTER TABLE organisations FORCE ROW LEVEL SECURITY;
ALTER TABLE organisation_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE organisation_memberships FORCE ROW LEVEL SECURITY;
ALTER TABLE organisation_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE organisation_invitations FORCE ROW LEVEL SECURITY;
ALTER TABLE audit_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_events FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY users_self ON users FOR SELECT TO faip_runtime
USING (id = nullif(current_setting('app.user_id', true), '')::uuid);
--> statement-breakpoint
-- This milestone exposes only the caller's own memberships, not a team roster.
-- Keeping this policy nonrecursive allows tenant admission to be checked safely.
CREATE POLICY memberships_self ON organisation_memberships FOR SELECT TO faip_runtime
USING (user_id = nullif(current_setting('app.user_id', true), '')::uuid
  AND EXISTS (SELECT 1 FROM users u WHERE u.id = user_id AND u.status = 'active' AND u.email_verified_at IS NOT NULL));
--> statement-breakpoint
CREATE POLICY organisations_member ON organisations FOR SELECT TO faip_runtime
USING (id = nullif(current_setting('app.organisation_id', true), '')::uuid
  AND EXISTS (SELECT 1 FROM organisation_memberships m WHERE m.organisation_id = organisations.id
    AND m.user_id = nullif(current_setting('app.user_id', true), '')::uuid AND m.status = 'active'));
--> statement-breakpoint
CREATE POLICY invitations_admin_read ON organisation_invitations FOR SELECT TO faip_runtime
USING (organisation_id = nullif(current_setting('app.organisation_id', true), '')::uuid
  AND EXISTS (SELECT 1 FROM organisation_memberships m WHERE m.organisation_id = organisation_invitations.organisation_id
    AND m.user_id = nullif(current_setting('app.user_id', true), '')::uuid AND m.status = 'active' AND m.role IN ('owner','admin')));
--> statement-breakpoint
CREATE POLICY audit_admin_read ON audit_events FOR SELECT TO faip_runtime
USING (scope = 'organisation' AND organisation_id = nullif(current_setting('app.organisation_id', true), '')::uuid
  AND EXISTS (SELECT 1 FROM organisation_memberships m WHERE m.organisation_id = audit_events.organisation_id
    AND m.user_id = nullif(current_setting('app.user_id', true), '')::uuid AND m.status = 'active' AND m.role IN ('owner','admin')));
--> statement-breakpoint
CREATE POLICY audit_member_insert ON audit_events FOR INSERT TO faip_runtime
WITH CHECK (scope = 'organisation' AND actor_user_id = nullif(current_setting('app.user_id', true), '')::uuid
  AND organisation_id = nullif(current_setting('app.organisation_id', true), '')::uuid
  AND EXISTS (SELECT 1 FROM organisation_memberships m JOIN organisations o ON o.id = m.organisation_id
    WHERE m.organisation_id = audit_events.organisation_id AND m.status = 'active' AND o.status = 'active'
    AND m.user_id = nullif(current_setting('app.user_id', true), '')::uuid));
--> statement-breakpoint
CREATE FUNCTION faip_touch_updated_at() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN NEW.updated_at = clock_timestamp(); RETURN NEW; END $$;
--> statement-breakpoint
CREATE TRIGGER users_updated BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION faip_touch_updated_at();
CREATE TRIGGER organisations_updated BEFORE UPDATE ON organisations FOR EACH ROW EXECUTE FUNCTION faip_touch_updated_at();
CREATE TRIGGER memberships_updated BEFORE UPDATE ON organisation_memberships FOR EACH ROW EXECUTE FUNCTION faip_touch_updated_at();
CREATE TRIGGER invitations_updated BEFORE UPDATE ON organisation_invitations FOR EACH ROW EXECUTE FUNCTION faip_touch_updated_at();
--> statement-breakpoint
CREATE FUNCTION faip_audit_immutable() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN RAISE EXCEPTION 'Audit events are append-only'; END $$;
--> statement-breakpoint
CREATE TRIGGER audit_immutable BEFORE UPDATE OR DELETE ON audit_events FOR EACH ROW EXECUTE FUNCTION faip_audit_immutable();
--> statement-breakpoint
REVOKE ALL ON FUNCTION faip_touch_updated_at(), faip_audit_immutable() FROM PUBLIC;
