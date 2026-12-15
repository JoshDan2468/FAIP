-- Dedicated function owner, never available to application or identity logins.
DO $$ BEGIN
 IF NOT EXISTS(SELECT FROM pg_roles WHERE rolname='faip_billing') THEN
 CREATE ROLE faip_billing NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS; END IF;
 REVOKE faip_billing FROM CURRENT_USER;
 IF EXISTS(SELECT FROM pg_roles WHERE rolname='faip_billing' AND (rolsuper OR rolbypassrls OR rolcanlogin OR rolcreaterole OR rolcreatedb OR rolinherit OR rolreplication))
 OR EXISTS(SELECT FROM pg_auth_members m WHERE
   (m.roleid=(SELECT oid FROM pg_roles WHERE rolname='faip_billing') AND
    (m.member<>(SELECT oid FROM pg_roles WHERE rolname=current_user) OR NOT(m.admin_option AND NOT m.inherit_option AND NOT m.set_option)))
   OR m.member=(SELECT oid FROM pg_roles WHERE rolname='faip_billing'))
 OR EXISTS(SELECT FROM pg_class WHERE relowner=(SELECT oid FROM pg_roles WHERE rolname='faip_billing'))
 OR EXISTS(SELECT FROM pg_namespace WHERE nspowner=(SELECT oid FROM pg_roles WHERE rolname='faip_billing')) THEN RAISE EXCEPTION 'Unsafe billing role'; END IF;
END $$;
--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO faip_billing;
GRANT EXECUTE ON FUNCTION public.faip_organisation_role(uuid) TO faip_billing;
GRANT SELECT(id,status) ON public.organisations TO faip_billing;
GRANT UPDATE(id) ON public.organisations TO faip_billing;
GRANT SELECT(id,organisation_id,status) ON public.organisation_memberships TO faip_billing;
GRANT INSERT ON public.audit_events TO faip_billing;
CREATE POLICY billing_org_read ON public.organisations FOR SELECT TO faip_billing USING(true);
CREATE POLICY billing_org_lock ON public.organisations FOR UPDATE TO faip_billing USING(true) WITH CHECK(true);
CREATE POLICY billing_members_read ON public.organisation_memberships FOR SELECT TO faip_billing USING(true);
CREATE POLICY billing_audit ON public.audit_events FOR INSERT TO faip_billing WITH CHECK(scope='organisation' AND actor_user_id=nullif(current_setting('app.user_id',true),'')::uuid AND organisation_id=nullif(current_setting('app.organisation_id',true),'')::uuid AND action IN ('subscription.configured','subscription.cancelled','subscription.seat_allocated','subscription.seat_released'));
--> statement-breakpoint
ALTER TABLE public.billing_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.billing_plans FORCE ROW LEVEL SECURITY;
ALTER TABLE public.billing_plan_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.billing_plan_versions FORCE ROW LEVEL SECURITY;
ALTER TABLE public.plan_entitlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.plan_entitlements FORCE ROW LEVEL SECURITY;
ALTER TABLE public.organisation_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organisation_subscriptions FORCE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_seat_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_seat_allocations FORCE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_usage_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_usage_events FORCE ROW LEVEL SECURITY;
GRANT SELECT ON public.billing_plans,public.billing_plan_versions,public.plan_entitlements,public.organisation_subscriptions,public.subscription_seat_allocations,public.subscription_usage_events TO faip_runtime,faip_billing;
GRANT INSERT,UPDATE ON public.organisation_subscriptions TO faip_billing;
GRANT INSERT,DELETE ON public.subscription_seat_allocations TO faip_billing;
-- No runtime usage writes: no feature consumes quota until a separately approved integration.
CREATE POLICY plan_catalog ON public.billing_plans FOR SELECT TO faip_runtime USING(enabled);
CREATE POLICY version_catalog ON public.billing_plan_versions FOR SELECT TO faip_runtime USING(published);
CREATE POLICY entitlement_catalog ON public.plan_entitlements FOR SELECT TO faip_runtime USING(EXISTS(SELECT FROM public.billing_plan_versions v WHERE v.id=plan_version_id AND v.published));
CREATE POLICY billing_plan_read ON public.billing_plans FOR SELECT TO faip_billing USING(true);
CREATE POLICY billing_version_read ON public.billing_plan_versions FOR SELECT TO faip_billing USING(true);
CREATE POLICY billing_entitlement_read ON public.plan_entitlements FOR SELECT TO faip_billing USING(true);
CREATE POLICY subscription_tenant_read ON public.organisation_subscriptions FOR SELECT TO faip_runtime USING(public.faip_organisation_role(organisation_id) IS NOT NULL);
CREATE POLICY seat_tenant_read ON public.subscription_seat_allocations FOR SELECT TO faip_runtime USING(public.faip_organisation_role(organisation_id) IS NOT NULL);
CREATE POLICY usage_tenant_read ON public.subscription_usage_events FOR SELECT TO faip_runtime USING(public.faip_organisation_role(organisation_id) IS NOT NULL);
CREATE POLICY billing_subscription ON public.organisation_subscriptions TO faip_billing USING(true) WITH CHECK(true);
CREATE POLICY billing_seats ON public.subscription_seat_allocations TO faip_billing USING(true) WITH CHECK(true);
CREATE POLICY billing_usage_read ON public.subscription_usage_events FOR SELECT TO faip_billing USING(true);
--> statement-breakpoint
INSERT INTO public.billing_plans(code,name) VALUES('free','Free'),('professional_team','Professional Team'),('enterprise','Enterprise');
INSERT INTO public.billing_plan_versions(id,plan_code,version,minimum_seats,maximum_seats,published) VALUES
 ('70a00000-0000-4000-8000-000000000001','free',1,1,1,true),
 ('70a00000-0000-4000-8000-000000000002','professional_team',1,2,NULL,true),
 ('70a00000-0000-4000-8000-000000000003','enterprise',1,1,NULL,true);
-- Conservative evaluation default: workspace access, no engineering execution quota.
-- Future limits require a new published version, not mutation of an existing contract.
INSERT INTO public.plan_entitlements(plan_version_id,feature,enabled,monthly_limit)
 SELECT v.id,f.feature,CASE WHEN f.feature='workspace.read' THEN true WHEN f.feature='assessments.write' THEN v.plan_code<>'free' ELSE false END,
 CASE WHEN f.feature='assessments.write' AND v.plan_code='free' THEN 0 ELSE NULL END
 FROM public.billing_plan_versions v CROSS JOIN (VALUES('workspace.read'),('assessments.write'),('predictions.execute')) f(feature);
--> statement-breakpoint
CREATE FUNCTION public.faip_subscription_guard() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE v public.billing_plan_versions; occupied integer;
BEGIN
 PERFORM 1 FROM public.organisations WHERE id=NEW.organisation_id FOR UPDATE;
 IF TG_OP='UPDATE' AND (NEW.id<>OLD.id OR NEW.organisation_id<>OLD.organisation_id) THEN RAISE EXCEPTION 'Immutable subscription identity' USING ERRCODE='P0003'; END IF;
 SELECT * INTO v FROM public.billing_plan_versions WHERE id=NEW.plan_version_id AND plan_code=NEW.plan_code;
 IF NOT FOUND OR NEW.seat_quantity<v.minimum_seats OR (v.maximum_seats IS NOT NULL AND NEW.seat_quantity>v.maximum_seats) THEN RAISE EXCEPTION 'SEAT_LIMIT' USING ERRCODE='P0003'; END IF;
 SELECT count(*) INTO occupied FROM public.organisation_memberships WHERE organisation_id=NEW.organisation_id AND status='active';
 IF occupied>NEW.seat_quantity THEN RAISE EXCEPTION 'SEAT_CAPACITY' USING ERRCODE='P0003'; END IF;
 IF TG_OP='UPDATE' AND NEW.status<>OLD.status AND NOT (
 (OLD.status='free' AND NEW.status IN('pending_activation','cancelled','suspended','expired')) OR
 (OLD.status='pending_activation' AND NEW.status IN('free','active','trialing','cancelled','suspended','expired')) OR
 (OLD.status='trialing' AND NEW.status IN('active','past_due','cancelled','suspended','expired')) OR
 (OLD.status='active' AND NEW.status IN('past_due','cancelled','suspended','expired')) OR
 (OLD.status='past_due' AND NEW.status IN('active','cancelled','suspended','expired')) OR
 (OLD.status='suspended' AND NEW.status IN('active','free','pending_activation','cancelled','expired')) OR
 (OLD.status IN('cancelled','expired') AND NEW.status IN('free','pending_activation'))
 ) THEN RAISE EXCEPTION 'INVALID_SUBSCRIPTION_TRANSITION' USING ERRCODE='P0003'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER subscription_guard BEFORE INSERT OR UPDATE ON public.organisation_subscriptions FOR EACH ROW EXECUTE FUNCTION public.faip_subscription_guard();
--> statement-breakpoint
CREATE FUNCTION public.faip_sync_subscription_seat() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE org uuid; member uuid; sub public.organisation_subscriptions; action_name text; inserted integer;
BEGIN
 org=CASE WHEN TG_OP='DELETE' THEN OLD.organisation_id ELSE NEW.organisation_id END;
 member=CASE WHEN TG_OP='DELETE' THEN OLD.id ELSE NEW.id END;
 IF TG_OP='UPDATE' AND (NEW.id<>OLD.id OR NEW.organisation_id<>OLD.organisation_id) THEN RAISE EXCEPTION 'Immutable membership identity' USING ERRCODE='P0003'; END IF;
 PERFORM 1 FROM public.organisations WHERE id=org FOR UPDATE;
 SELECT * INTO sub FROM public.organisation_subscriptions WHERE organisation_id=org;
 IF NOT FOUND THEN RETURN NULL; END IF;
 IF TG_OP<>'DELETE' AND NEW.status='active' THEN
  INSERT INTO public.subscription_seat_allocations(membership_id,organisation_id,subscription_id) VALUES(member,org,sub.id) ON CONFLICT(membership_id) DO NOTHING;
  GET DIAGNOSTICS inserted=ROW_COUNT;
  IF (SELECT count(*) FROM public.subscription_seat_allocations WHERE subscription_id=sub.id)>sub.seat_quantity THEN RAISE EXCEPTION 'SEAT_CAPACITY' USING ERRCODE='P0003'; END IF;
  IF inserted>0 THEN action_name='subscription.seat_allocated'; END IF;
 ELSE
  DELETE FROM public.subscription_seat_allocations WHERE membership_id=member;
  GET DIAGNOSTICS inserted=ROW_COUNT;
  IF inserted>0 THEN action_name='subscription.seat_released'; END IF;
 END IF;
 IF action_name IS NOT NULL THEN
  INSERT INTO public.audit_events(scope,actor_user_id,organisation_id,action,target_type,target_id) VALUES('organisation',nullif(current_setting('app.user_id',true),'')::uuid,org,action_name,'membership',member);
 END IF;
 RETURN NULL;
END $$;
CREATE TRIGGER subscription_membership_seat AFTER INSERT OR UPDATE OR DELETE ON public.organisation_memberships FOR EACH ROW EXECUTE FUNCTION public.faip_sync_subscription_seat();
--> statement-breakpoint
CREATE FUNCTION public.faip_configure_subscription(p_org uuid,p_plan uuid,p_seats integer,p_expected integer,p_cancel boolean DEFAULT false) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE v public.billing_plan_versions; sub public.organisation_subscriptions; result uuid; desired text;
BEGIN
 PERFORM 1 FROM public.organisations WHERE id=p_org AND status='active' FOR UPDATE;
 IF NOT FOUND OR public.faip_organisation_role(p_org) IS DISTINCT FROM 'owner' THEN RAISE EXCEPTION 'Owner required' USING ERRCODE='42501'; END IF;
 SELECT * INTO sub FROM public.organisation_subscriptions WHERE organisation_id=p_org;
 IF p_expected IS NULL OR p_expected<>coalesce(sub.version,0) THEN RAISE EXCEPTION 'STALE_SUBSCRIPTION' USING ERRCODE='P0003'; END IF;
 IF sub.status IS NOT NULL AND sub.status NOT IN('free','pending_activation','cancelled','expired') THEN RAISE EXCEPTION 'VERIFIED_COMMERCIAL_WORKFLOW_REQUIRED' USING ERRCODE='P0003'; END IF;
 IF p_cancel THEN
  IF sub.status IS NULL OR sub.status NOT IN('free','pending_activation') THEN RAISE EXCEPTION 'CANCELLATION_UNAVAILABLE' USING ERRCODE='P0003'; END IF;
  UPDATE public.organisation_subscriptions SET status='cancelled',version=version+1,updated_at=clock_timestamp() WHERE id=sub.id RETURNING id INTO result;
 ELSE
  SELECT v0.* INTO v FROM public.billing_plan_versions v0 JOIN public.billing_plans p ON p.code=v0.plan_code WHERE v0.id=p_plan AND v0.published AND p.enabled;
  IF NOT FOUND OR p_seats IS NULL OR p_seats<1 OR p_seats>100000 THEN RAISE EXCEPTION 'PLAN_UNAVAILABLE' USING ERRCODE='P0003'; END IF;
  desired=CASE WHEN v.plan_code='free' THEN 'free' ELSE 'pending_activation' END;
  INSERT INTO public.organisation_subscriptions(organisation_id,plan_version_id,plan_code,status,seat_quantity) VALUES(p_org,v.id,v.plan_code,desired,p_seats)
  ON CONFLICT(organisation_id) DO UPDATE SET plan_version_id=EXCLUDED.plan_version_id,plan_code=EXCLUDED.plan_code,status=EXCLUDED.status,seat_quantity=EXCLUDED.seat_quantity,version=organisation_subscriptions.version+1,updated_at=clock_timestamp() RETURNING id INTO result;
  INSERT INTO public.subscription_seat_allocations(membership_id,organisation_id,subscription_id) SELECT id,p_org,result FROM public.organisation_memberships WHERE organisation_id=p_org AND status='active' ON CONFLICT(membership_id) DO NOTHING;
 END IF;
 INSERT INTO public.audit_events(scope,actor_user_id,organisation_id,action,target_type,target_id) VALUES('organisation',nullif(current_setting('app.user_id',true),'')::uuid,p_org,CASE WHEN p_cancel THEN 'subscription.cancelled' ELSE 'subscription.configured' END,'subscription',result);
 RETURN result;
END $$;
--> statement-breakpoint
GRANT CREATE ON SCHEMA public TO faip_billing;
GRANT faip_billing TO CURRENT_USER;
ALTER FUNCTION public.faip_subscription_guard() OWNER TO faip_billing;
ALTER FUNCTION public.faip_sync_subscription_seat() OWNER TO faip_billing;
ALTER FUNCTION public.faip_configure_subscription(uuid,uuid,integer,integer,boolean) OWNER TO faip_billing;
REVOKE CREATE ON SCHEMA public FROM faip_billing;
REVOKE faip_billing FROM CURRENT_USER;
REVOKE ALL ON FUNCTION public.faip_subscription_guard(),public.faip_sync_subscription_seat(),public.faip_configure_subscription(uuid,uuid,integer,integer,boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.faip_configure_subscription(uuid,uuid,integer,integer,boolean) TO faip_runtime;
--> statement-breakpoint
-- Published plan versions and entitlements are immutable. Add versions to change limits.
CREATE FUNCTION public.faip_immutable_plan_version() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
 IF TG_TABLE_NAME='billing_plan_versions' THEN
  IF OLD.published THEN RAISE EXCEPTION 'Published plan versions are immutable'; END IF;
 ELSE
  IF EXISTS(SELECT FROM public.billing_plan_versions WHERE id=CASE WHEN TG_OP='INSERT' THEN NEW.plan_version_id ELSE OLD.plan_version_id END AND published)
  OR (TG_OP='UPDATE' AND EXISTS(SELECT FROM public.billing_plan_versions WHERE id=NEW.plan_version_id AND published)) THEN RAISE EXCEPTION 'Published plan versions are immutable'; END IF;
 END IF;
 RETURN CASE WHEN TG_OP='DELETE' THEN OLD ELSE NEW END;
END $$;
CREATE TRIGGER immutable_plan_version BEFORE UPDATE OR DELETE ON public.billing_plan_versions FOR EACH ROW EXECUTE FUNCTION public.faip_immutable_plan_version();
CREATE TRIGGER immutable_plan_entitlement BEFORE INSERT OR UPDATE OR DELETE ON public.plan_entitlements FOR EACH ROW EXECUTE FUNCTION public.faip_immutable_plan_version();
REVOKE ALL ON FUNCTION public.faip_immutable_plan_version() FROM PUBLIC;
--> statement-breakpoint
GRANT SELECT ON public.billing_plans,public.organisation_subscriptions,public.subscription_seat_allocations TO faip_reporting;
CREATE POLICY reporting_billing_plans ON public.billing_plans FOR SELECT TO faip_reporting USING(true);
CREATE POLICY reporting_subscriptions ON public.organisation_subscriptions FOR SELECT TO faip_reporting USING(true);
CREATE POLICY reporting_seats ON public.subscription_seat_allocations FOR SELECT TO faip_reporting USING(true);
CREATE FUNCTION public.faip_admin_subscriptions(p_page integer,p_size integer,p_request uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE result jsonb;
BEGIN
 PERFORM public.faip_require_reporter();
 IF p_request IS NULL OR p_page IS NULL OR p_size IS NULL OR p_page<1 OR p_page>10000 OR p_size<1 OR p_size>50 THEN RAISE EXCEPTION 'Invalid report request' USING ERRCODE='42501'; END IF;
 WITH records AS MATERIALIZED(SELECT s.organisation_id,o.name,s.plan_code,s.status,s.seat_quantity,(SELECT count(*) FROM public.subscription_seat_allocations a WHERE a.subscription_id=s.id)::integer AS allocated FROM public.organisation_subscriptions s JOIN public.organisations o ON o.id=s.organisation_id),
 paged AS(SELECT * FROM records ORDER BY organisation_id LIMIT p_size OFFSET (p_page-1)*p_size)
 SELECT jsonb_build_object('asOf',statement_timestamp(),'page',p_page,'size',p_size,'total',(SELECT count(*) FROM records),
 'items',coalesce((SELECT jsonb_agg(jsonb_build_object('organisationId',organisation_id,'organisationName',name,'planCode',plan_code,'status',status,'seatQuantity',seat_quantity,'allocatedSeats',allocated,'availableSeats',seat_quantity-allocated) ORDER BY organisation_id) FROM paged),'[]'::jsonb),
 'totals',(SELECT jsonb_build_object('subscriptions',count(*),'allocatedSeats',coalesce(sum(allocated),0),'availableSeats',coalesce(sum(seat_quantity-allocated),0),'unconfiguredOrganisations',(SELECT count(*) FROM public.organisations o WHERE NOT EXISTS(SELECT FROM records r WHERE r.organisation_id=o.id))) FROM records),
 'byPlan',(SELECT jsonb_agg(jsonb_build_object('code',p.code,'name',p.name,'subscriptions',(SELECT count(*) FROM records r WHERE r.plan_code=p.code),'allocatedSeats',coalesce((SELECT sum(allocated) FROM records r WHERE r.plan_code=p.code),0),'availableSeats',coalesce((SELECT sum(seat_quantity-allocated) FROM records r WHERE r.plan_code=p.code),0)) ORDER BY p.code) FROM public.billing_plans p),
 'byStatus',coalesce((SELECT jsonb_agg(jsonb_build_object('status',status,'subscriptions',n) ORDER BY status) FROM (SELECT status,count(*) n FROM records GROUP BY status) grouped),'[]'::jsonb)) INTO result;
 INSERT INTO public.audit_events(scope,actor_user_id,action,target_type,metadata) VALUES('platform',nullif(current_setting('app.user_id',true),'')::uuid,'admin.report.read','report',jsonb_build_object('requestId',p_request::text,'outcome','success','reasonCode','SUBSCRIPTIONS'));
 RETURN result;
END $$;
GRANT CREATE ON SCHEMA public TO faip_reporting;
GRANT faip_reporting TO CURRENT_USER;
ALTER FUNCTION public.faip_admin_subscriptions(integer,integer,uuid) OWNER TO faip_reporting;
REVOKE CREATE ON SCHEMA public FROM faip_reporting;
REVOKE faip_reporting FROM CURRENT_USER;
REVOKE ALL ON FUNCTION public.faip_admin_subscriptions(integer,integer,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.faip_admin_subscriptions(integer,integer,uuid) TO faip_runtime;
--> statement-breakpoint
GRANT SELECT(organisation_id,status,expires_at) ON public.organisation_invitations TO faip_billing;
CREATE POLICY billing_invitation_counts ON public.organisation_invitations FOR SELECT TO faip_billing USING(true);
CREATE FUNCTION public.faip_subscription_snapshot(p_org uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT jsonb_build_object('subscription',(SELECT jsonb_build_object('id',s.id,'organisationId',s.organisation_id,'planVersionId',s.plan_version_id,'planCode',s.plan_code,'status',s.status,'seatQuantity',s.seat_quantity,'version',s.version,'updatedAt',s.updated_at) FROM public.organisation_subscriptions s WHERE s.organisation_id=p_org),
 'seats',jsonb_build_object('quantity',(SELECT seat_quantity FROM public.organisation_subscriptions WHERE organisation_id=p_org),
 'allocated',(SELECT count(*) FROM public.subscription_seat_allocations WHERE organisation_id=p_org),
 'available',(SELECT seat_quantity-(SELECT count(*) FROM public.subscription_seat_allocations WHERE organisation_id=p_org) FROM public.organisation_subscriptions WHERE organisation_id=p_org),
 'activeMembers',(SELECT count(*) FROM public.organisation_memberships WHERE organisation_id=p_org AND status='active'),
 'pendingInvitations',(SELECT count(*) FROM public.organisation_invitations WHERE organisation_id=p_org AND status='pending' AND expires_at>statement_timestamp()),'reservationPolicy','active_members_only'),
 'canManage',public.faip_organisation_role(p_org)='owner','paymentsEnabled',false)
 WHERE public.faip_organisation_role(p_org) IS NOT NULL
$$;
GRANT CREATE ON SCHEMA public TO faip_billing;
GRANT faip_billing TO CURRENT_USER;
ALTER FUNCTION public.faip_subscription_snapshot(uuid) OWNER TO faip_billing;
REVOKE CREATE ON SCHEMA public FROM faip_billing;
REVOKE faip_billing FROM CURRENT_USER;
REVOKE ALL ON FUNCTION public.faip_subscription_snapshot(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.faip_subscription_snapshot(uuid) TO faip_runtime;
