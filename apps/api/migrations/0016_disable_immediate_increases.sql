-- No provider atomic price cap has been established; fail closed.
GRANT faip_billing TO CURRENT_USER;
ALTER FUNCTION public.faip_sandbox_request(uuid,text,text,integer,integer,uuid,integer) OWNER TO CURRENT_USER;
CREATE OR REPLACE FUNCTION public.faip_sandbox_request(p_org uuid,p_kind text,p_interval text,p_seats integer,p_version integer,p_request uuid,p_max integer DEFAULT NULL) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE a public.sandbox_billing_accounts; op public.sandbox_billing_operations; actor uuid=nullif(current_setting('app.user_id',true),'')::uuid; result uuid; sub public.organisation_subscriptions; occupied integer;
BEGIN
 PERFORM 1 FROM public.organisations WHERE id=p_org AND status='active' FOR UPDATE;
 IF NOT FOUND OR public.faip_organisation_role(p_org) IS DISTINCT FROM 'owner' THEN RAISE EXCEPTION 'Owner required' USING ERRCODE='42501'; END IF;
 IF NOT EXISTS(SELECT FROM public.auth_sessions s JOIN public.auth_mfa_sessions m ON m.session_id=s.id AND m.user_id=s.user_id JOIN public.users u ON u.id=s.user_id JOIN public.auth_two_factors f ON f.user_id=u.id AND f.verified
 WHERE s.id::text=current_setting('app.session_id',true) AND s.user_id=actor AND s.expires_at>clock_timestamp() AND s.created_at BETWEEN clock_timestamp()-interval '5 minutes' AND clock_timestamp() AND m.verified_at BETWEEN clock_timestamp()-interval '5 minutes' AND clock_timestamp() AND u.two_factor_enabled AND u.status='active' AND u.email_verified_at IS NOT NULL) THEN RAISE EXCEPTION 'Recent MFA required' USING ERRCODE='42501'; END IF;
 IF p_kind NOT IN('checkout','increase','decrease','cancel') OR p_seats NOT BETWEEN 2 AND 100000 OR p_interval NOT IN('month','year') OR p_request IS NULL OR p_version IS NULL THEN RAISE EXCEPTION 'Invalid command' USING ERRCODE='P0003'; END IF;
 IF p_kind='increase' THEN RAISE EXCEPTION 'Immediate seat increases disabled' USING ERRCODE='P0003'; END IF;
 SELECT * INTO op FROM public.sandbox_billing_operations WHERE organisation_id=p_org AND request_id=p_request;
 IF FOUND THEN
  IF op.kind<>p_kind OR op.seats<>p_seats OR op.interval<>p_interval OR op.maximum_charge_minor IS DISTINCT FROM p_max THEN RAISE EXCEPTION 'Idempotency mismatch' USING ERRCODE='P0003'; END IF; RETURN op.id;
 END IF;
 SELECT * INTO a FROM public.sandbox_billing_accounts WHERE organisation_id=p_org;
 IF p_version<>coalesce(a.version,0) THEN RAISE EXCEPTION 'Stale billing version' USING ERRCODE='P0003'; END IF;
 SELECT count(*) INTO occupied FROM public.organisation_memberships WHERE organisation_id=p_org AND status='active';
 IF occupied>p_seats THEN RAISE EXCEPTION 'Capacity below occupancy' USING ERRCODE='P0003'; END IF;
 IF p_kind='increase' AND (p_max IS NULL OR p_max<0 OR p_max>2000000000) THEN RAISE EXCEPTION 'Quote required' USING ERRCODE='P0003'; END IF;
 IF EXISTS(SELECT FROM public.sandbox_billing_operations WHERE organisation_id=p_org AND kind='increase' AND state='accepted') THEN
  RAISE EXCEPTION 'Awaiting verified amendment payment' USING ERRCODE='P0003';
 END IF;
 IF p_kind='checkout' THEN
  IF a.id IS NOT NULL THEN RAISE EXCEPTION 'Checkout already exists' USING ERRCODE='P0003'; END IF;
  SELECT * INTO sub FROM public.organisation_subscriptions WHERE organisation_id=p_org;
  IF sub.status IS NOT NULL AND sub.status NOT IN('free','pending_activation','cancelled','expired') THEN RAISE EXCEPTION 'Existing commercial state' USING ERRCODE='P0003'; END IF;
  PERFORM public.faip_configure_subscription_7a(p_org,'70a00000-0000-4000-8000-000000000002',p_seats,coalesce(sub.version,0),false);
  INSERT INTO public.sandbox_billing_accounts(organisation_id,interval,seats) VALUES(p_org,p_interval,p_seats);
 ELSE
  IF a.status<>'active' OR a.paid_until<=clock_timestamp() OR a.provider_subscription_id IS NULL OR a.cancel_at IS NOT NULL OR a.pending_seats IS NOT NULL THEN RAISE EXCEPTION 'No amendable funded agreement' USING ERRCODE='P0003'; END IF;
  IF p_interval<>a.interval OR (p_kind='increase' AND p_seats<=a.seats) OR (p_kind='decrease' AND p_seats>=a.seats) THEN RAISE EXCEPTION 'Invalid amendment' USING ERRCODE='P0003'; END IF;
  UPDATE public.sandbox_billing_accounts SET version=version+1,updated_at=clock_timestamp() WHERE organisation_id=p_org;
 END IF;
 INSERT INTO public.sandbox_billing_operations(organisation_id,request_id,kind,seats,interval,maximum_charge_minor) VALUES(p_org,p_request,p_kind,p_seats,p_interval,p_max) RETURNING id INTO result;
 INSERT INTO public.audit_events(scope,actor_user_id,organisation_id,action,target_type,target_id) VALUES('organisation',actor,p_org,'billing.command_requested','billing_operation',result);
 RETURN result;
END $$;

--> statement-breakpoint
GRANT CREATE ON SCHEMA public TO faip_billing;
GRANT faip_billing TO CURRENT_USER;
ALTER FUNCTION public.faip_sandbox_request(uuid,text,text,integer,integer,uuid,integer) OWNER TO faip_billing;
REVOKE CREATE ON SCHEMA public FROM faip_billing;
REVOKE faip_billing FROM CURRENT_USER;
-- Only a leased, queued legacy increase may be retired. No mutation/retry of unknown charges.
CREATE FUNCTION public.faip_sandbox_block_increase(p_id uuid,p_lease uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE op public.sandbox_billing_operations;
BEGIN
 SELECT * INTO op FROM public.sandbox_billing_operations WHERE id=p_id;
 PERFORM 1 FROM public.organisations WHERE id=op.organisation_id FOR UPDATE;
 SELECT * INTO op FROM public.sandbox_billing_operations WHERE id=p_id FOR UPDATE;
 IF p_lease IS NULL OR op.lease_until IS NULL OR op.kind IS DISTINCT FROM 'increase' OR op.state IS DISTINCT FROM 'submitting' OR op.lease_id IS DISTINCT FROM p_lease OR op.lease_until<=clock_timestamp() THEN RAISE EXCEPTION 'Invalid increase lease'; END IF;
 PERFORM public.faip_sandbox_finish(p_id,p_lease,'failed',NULL);
 UPDATE public.sandbox_billing_operations SET reason_code='IMMEDIATE_SEAT_INCREASE_DISABLED' WHERE id=p_id;
 INSERT INTO public.audit_events(scope,actor_user_id,organisation_id,action,target_type,target_id,metadata)
 VALUES('organisation',NULL,op.organisation_id,'billing.increase_disabled','billing_operation',p_id,jsonb_build_object('reasonCode','IMMEDIATE_SEAT_INCREASE_DISABLED'));
END $$;
--> statement-breakpoint
GRANT CREATE ON SCHEMA public TO faip_billing;
GRANT faip_billing TO CURRENT_USER;
ALTER FUNCTION public.faip_sandbox_block_increase(uuid,uuid) OWNER TO faip_billing;
REVOKE CREATE ON SCHEMA public FROM faip_billing;
REVOKE faip_billing FROM CURRENT_USER;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.faip_sandbox_block_increase(uuid,uuid) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.faip_sandbox_block_increase(uuid,uuid) TO faip_payments;
