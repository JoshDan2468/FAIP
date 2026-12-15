-- Custom SQL migration file, put your code below! --
-- Dedicated NOLOGIN function owner; no BYPASSRLS, no tenant runtime membership.
DO $$ BEGIN
 IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='faip_org_policy') THEN
  CREATE ROLE faip_org_policy NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
 END IF;
 IF EXISTS (SELECT FROM pg_roles WHERE rolname='faip_org_policy' AND (rolsuper OR rolbypassrls OR rolcanlogin OR rolcreaterole)) THEN RAISE EXCEPTION 'Unsafe policy role'; END IF;
END $$;
--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO faip_org_policy;
GRANT SELECT ON users,organisations,organisation_memberships,organisation_invitations TO faip_org_policy;
GRANT INSERT ON organisations,organisation_memberships,audit_events TO faip_org_policy;
GRANT UPDATE(id) ON organisations TO faip_org_policy;
GRANT UPDATE(role,status,accepted_at,invited_at) ON organisation_memberships TO faip_org_policy;
GRANT UPDATE(status,accepted_at,accepted_by_user_id) ON organisation_invitations TO faip_org_policy;
CREATE POLICY policy_identity_read ON users FOR SELECT TO faip_org_policy USING(true);
CREATE POLICY policy_org_read ON organisations FOR SELECT TO faip_org_policy USING(true);
CREATE POLICY policy_org_lock ON organisations FOR UPDATE TO faip_org_policy USING(true) WITH CHECK(true);
CREATE POLICY policy_org_create ON organisations FOR INSERT TO faip_org_policy WITH CHECK(created_by_user_id=nullif(current_setting('app.user_id',true),'')::uuid AND status='active');
CREATE POLICY policy_members_read ON organisation_memberships FOR SELECT TO faip_org_policy USING(true);
CREATE POLICY policy_members_create ON organisation_memberships FOR INSERT TO faip_org_policy WITH CHECK(true);
CREATE POLICY policy_members_update ON organisation_memberships FOR UPDATE TO faip_org_policy USING(true) WITH CHECK(true);
CREATE POLICY policy_invites_read ON organisation_invitations FOR SELECT TO faip_org_policy USING(true);
CREATE POLICY policy_invites_update ON organisation_invitations FOR UPDATE TO faip_org_policy USING(true) WITH CHECK(true);
CREATE POLICY policy_org_audit ON audit_events FOR INSERT TO faip_org_policy WITH CHECK(scope='organisation' AND actor_user_id=nullif(current_setting('app.user_id',true),'')::uuid AND organisation_id=nullif(current_setting('app.organisation_id',true),'')::uuid);
--> statement-breakpoint
CREATE FUNCTION public.faip_organisation_role(p_org uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT m.role::text FROM public.organisation_memberships m JOIN public.users u ON u.id=m.user_id JOIN public.organisations o ON o.id=m.organisation_id
 WHERE m.organisation_id=p_org AND p_org=nullif(current_setting('app.organisation_id',true),'')::uuid
 AND m.user_id=nullif(current_setting('app.user_id',true),'')::uuid AND m.status='active' AND u.status='active' AND u.email_verified_at IS NOT NULL AND o.status='active'
$$;
--> statement-breakpoint
CREATE FUNCTION public.faip_create_organisation(p_name text,p_industry text,p_country text,p_description text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=nullif(current_setting('app.user_id',true),'')::uuid; result uuid;
BEGIN
 IF NOT EXISTS(SELECT FROM public.users WHERE id=actor AND status='active' AND email_verified_at IS NOT NULL) THEN RAISE EXCEPTION USING ERRCODE='P0002',MESSAGE='ACCOUNT_UNAVAILABLE'; END IF;
 INSERT INTO public.organisations(name,industry,country,description,created_by_user_id) VALUES(p_name,p_industry,p_country,p_description,actor) RETURNING id INTO result;
 INSERT INTO public.organisation_memberships(organisation_id,user_id,role,status,accepted_at) VALUES(result,actor,'owner','active',clock_timestamp());
 PERFORM set_config('app.organisation_id',result::text,true);
 INSERT INTO public.audit_events(scope,actor_user_id,organisation_id,action,target_type,target_id) VALUES('organisation',actor,result,'organisation.created','organisation',result);
 RETURN result;
END $$;
--> statement-breakpoint
CREATE FUNCTION public.faip_my_organisations(p_limit integer,p_after uuid) RETURNS TABLE("id" uuid,"name" text,"industry" text,"country" text,"description" text,"status" text,"version" integer,"role" text,"createdAt" timestamptz,"updatedAt" timestamptz) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT o.id,o.name,o.industry,o.country,o.description,o.status::text,o.version,m.role::text,o.created_at,o.updated_at
 FROM public.organisations o JOIN public.organisation_memberships m ON m.organisation_id=o.id JOIN public.users u ON u.id=m.user_id
 WHERE m.user_id=nullif(current_setting('app.user_id',true),'')::uuid AND m.status='active' AND u.status='active' AND u.email_verified_at IS NOT NULL AND o.status='active'
 AND (p_after IS NULL OR o.id>p_after) ORDER BY o.id LIMIT least(101,greatest(1,p_limit))
$$;
--> statement-breakpoint
CREATE FUNCTION public.faip_member_directory(p_org uuid,p_limit integer,p_after uuid) RETURNS TABLE("id" uuid,"organisationId" uuid,"userId" uuid,"role" text,"status" text,"acceptedAt" timestamptz,"displayName" text,"email" text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT m.id,m.organisation_id,m.user_id,m.role::text,m.status::text,m.accepted_at,u.display_name,u.email
 FROM public.organisation_memberships m JOIN public.users u ON u.id=m.user_id
 WHERE public.faip_organisation_role(p_org) IS NOT NULL AND m.organisation_id=p_org AND m.status<>'removed' AND (p_after IS NULL OR m.id>p_after)
 ORDER BY m.id LIMIT least(101,greatest(1,p_limit))
$$;
--> statement-breakpoint
CREATE FUNCTION public.faip_accept_invitation(p_org uuid,p_digest text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid:=nullif(current_setting('app.user_id',true),'')::uuid; recipient text; inv public.organisation_invitations; existing public.organisation_memberships; issuer_role text;
BEGIN
 SELECT email INTO recipient FROM public.users WHERE id=actor AND status='active' AND email_verified_at IS NOT NULL;
 IF recipient IS NULL THEN RAISE EXCEPTION USING ERRCODE='P0002',MESSAGE='INVITATION_UNAVAILABLE'; END IF;
 PERFORM 1 FROM public.organisations WHERE id=p_org AND status='active' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='P0002',MESSAGE='INVITATION_UNAVAILABLE'; END IF;
 SELECT * INTO inv FROM public.organisation_invitations WHERE organisation_id=p_org AND token_digest=p_digest FOR UPDATE;
 IF NOT FOUND OR inv.status<>'pending' OR inv.expires_at<=clock_timestamp() OR inv.email<>recipient THEN RAISE EXCEPTION USING ERRCODE='P0002',MESSAGE='INVITATION_UNAVAILABLE'; END IF;
 SELECT m.role::text INTO issuer_role FROM public.organisation_memberships m JOIN public.users u ON u.id=m.user_id WHERE m.organisation_id=p_org AND m.user_id=inv.invited_by_user_id AND m.status='active' AND u.status='active' AND u.email_verified_at IS NOT NULL;
 IF issuer_role IS NULL OR issuer_role NOT IN('owner','admin') OR (issuer_role='admin' AND inv.role='admin') THEN RAISE EXCEPTION USING ERRCODE='P0002',MESSAGE='INVITATION_UNAVAILABLE'; END IF;
 SELECT * INTO existing FROM public.organisation_memberships WHERE organisation_id=p_org AND user_id=actor FOR UPDATE;
 IF FOUND AND existing.status<>'removed' THEN RAISE EXCEPTION USING ERRCODE='P0003',MESSAGE='MEMBERSHIP_EXISTS'; END IF;
 PERFORM set_config('app.organisation_id',p_org::text,true);
 INSERT INTO public.organisation_memberships(organisation_id,user_id,role,status,invited_at,accepted_at) VALUES(p_org,actor,inv.role,'active',inv.created_at,clock_timestamp())
 ON CONFLICT(organisation_id,user_id) DO UPDATE SET role=EXCLUDED.role,status='active',invited_at=EXCLUDED.invited_at,accepted_at=EXCLUDED.accepted_at;
 UPDATE public.organisation_invitations SET status='accepted',accepted_at=clock_timestamp(),accepted_by_user_id=actor WHERE id=inv.id;
 INSERT INTO public.audit_events(scope,actor_user_id,organisation_id,action,target_type,target_id) VALUES('organisation',actor,p_org,'invitation.accepted','invitation',inv.id);
 RETURN p_org;
END $$;
--> statement-breakpoint
CREATE FUNCTION public.faip_member_lookup(p_org uuid,p_member uuid,p_email text) RETURNS TABLE("id" uuid,"status" text,"accountActive" boolean) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT m.id,m.status::text,(u.status='active' AND u.email_verified_at IS NOT NULL) FROM public.organisation_memberships m JOIN public.users u ON u.id=m.user_id
 WHERE public.faip_organisation_role(p_org) IS NOT NULL AND m.organisation_id=p_org AND m.status<>'removed' AND (p_member IS NULL OR m.id=p_member) AND (p_email IS NULL OR u.email=p_email) LIMIT 1
$$;
--> statement-breakpoint
-- Assign a dedicated non-login owner, revoke default PUBLIC execution and
-- remove temporary schema CREATE. Neither runtime can become this role.
GRANT faip_org_policy TO CURRENT_USER;
GRANT CREATE ON SCHEMA public TO faip_org_policy;
ALTER FUNCTION public.faip_organisation_role(uuid) OWNER TO faip_org_policy;
ALTER FUNCTION public.faip_create_organisation(text,text,text,text) OWNER TO faip_org_policy;
ALTER FUNCTION public.faip_my_organisations(integer,uuid) OWNER TO faip_org_policy;
ALTER FUNCTION public.faip_member_directory(uuid,integer,uuid) OWNER TO faip_org_policy;
ALTER FUNCTION public.faip_accept_invitation(uuid,text) OWNER TO faip_org_policy;
ALTER FUNCTION public.faip_member_lookup(uuid,uuid,text) OWNER TO faip_org_policy;
REVOKE CREATE ON SCHEMA public FROM faip_org_policy;
REVOKE faip_org_policy FROM CURRENT_USER;
REVOKE ALL ON FUNCTION public.faip_organisation_role(uuid),public.faip_create_organisation(text,text,text,text),public.faip_my_organisations(integer,uuid),public.faip_member_directory(uuid,integer,uuid),public.faip_accept_invitation(uuid,text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.faip_member_lookup(uuid,uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.faip_organisation_role(uuid),public.faip_create_organisation(text,text,text,text),public.faip_my_organisations(integer,uuid),public.faip_member_directory(uuid,integer,uuid),public.faip_accept_invitation(uuid,text) TO faip_runtime;
GRANT EXECUTE ON FUNCTION public.faip_member_lookup(uuid,uuid,text) TO faip_runtime;
--> statement-breakpoint
GRANT UPDATE(name,industry,country,description,version) ON organisations TO faip_runtime;
GRANT UPDATE(role,status) ON organisation_memberships TO faip_runtime;
GRANT INSERT ON organisation_invitations TO faip_runtime;
GRANT UPDATE(status) ON organisation_invitations TO faip_runtime;
CREATE POLICY organisation_manager_update ON organisations FOR UPDATE TO faip_runtime USING(public.faip_organisation_role(id) IN('owner','admin')) WITH CHECK(public.faip_organisation_role(id) IN('owner','admin'));
CREATE POLICY membership_roster ON organisation_memberships FOR SELECT TO faip_runtime USING(public.faip_organisation_role(organisation_id) IS NOT NULL);
CREATE POLICY membership_manager_update ON organisation_memberships FOR UPDATE TO faip_runtime USING(public.faip_organisation_role(organisation_id)='owner' OR (public.faip_organisation_role(organisation_id)='admin' AND role IN('engineer','viewer'))) WITH CHECK(public.faip_organisation_role(organisation_id)='owner' OR (public.faip_organisation_role(organisation_id)='admin' AND role IN('engineer','viewer')));
CREATE POLICY invitations_manager_create ON organisation_invitations FOR INSERT TO faip_runtime WITH CHECK(invited_by_user_id=nullif(current_setting('app.user_id',true),'')::uuid AND (public.faip_organisation_role(organisation_id)='owner' OR (public.faip_organisation_role(organisation_id)='admin' AND role IN('engineer','viewer'))));
CREATE POLICY invitations_manager_update ON organisation_invitations FOR UPDATE TO faip_runtime USING(public.faip_organisation_role(organisation_id)='owner' OR (public.faip_organisation_role(organisation_id)='admin' AND role IN('engineer','viewer'))) WITH CHECK(status IN('revoked','expired') AND (public.faip_organisation_role(organisation_id)='owner' OR (public.faip_organisation_role(organisation_id)='admin' AND role IN('engineer','viewer'))));
--> statement-breakpoint
CREATE FUNCTION public.faip_last_owner_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
 PERFORM 1 FROM public.organisations WHERE id=OLD.organisation_id FOR UPDATE;
 IF OLD.role='owner' AND OLD.status='active' AND (TG_OP='DELETE' OR NEW.role<>'owner' OR NEW.status<>'active')
 AND NOT EXISTS(SELECT FROM public.organisation_memberships WHERE organisation_id=OLD.organisation_id AND id<>OLD.id AND role='owner' AND status='active') THEN
 RAISE EXCEPTION USING ERRCODE='P0003',MESSAGE='LAST_OWNER'; END IF;
 RETURN CASE WHEN TG_OP='DELETE' THEN OLD ELSE NEW END;
END $$;
--> statement-breakpoint
CREATE TRIGGER membership_owner_guard BEFORE UPDATE OR DELETE ON organisation_memberships FOR EACH ROW EXECUTE FUNCTION public.faip_last_owner_guard();
REVOKE ALL ON FUNCTION public.faip_last_owner_guard() FROM PUBLIC;
