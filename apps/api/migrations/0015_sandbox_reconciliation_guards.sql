-- Financial observations and consent limits do not confer tenant authority.
GRANT faip_billing TO CURRENT_USER;
ALTER FUNCTION public.faip_sandbox_apply(jsonb) OWNER TO CURRENT_USER;
CREATE OR REPLACE FUNCTION public.faip_sandbox_apply(p jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE a public.sandbox_billing_accounts; op public.sandbox_billing_operations; org uuid; qty integer=(p->>'seats')::integer; ending timestamptz=(p->>'periodEnd')::timestamptz; starting timestamptz=(p->>'periodStart')::timestamptz; newstatus text; oldtx public.sandbox_billing_transactions; occupied integer;
BEGIN
 IF p->>'operationId' IS NOT NULL THEN SELECT * INTO op FROM public.sandbox_billing_operations WHERE id=(p->>'operationId')::uuid; END IF;
 SELECT organisation_id INTO org FROM public.sandbox_billing_accounts WHERE provider_subscription_id=p->>'subscriptionId';
 org=coalesce(org,op.organisation_id);
 IF org IS NULL THEN RAISE EXCEPTION 'Unmapped payment'; END IF;
 PERFORM 1 FROM public.organisations WHERE id=org FOR UPDATE;
 SELECT * INTO a FROM public.sandbox_billing_accounts WHERE organisation_id=org FOR UPDATE;
 IF p->>'operationId' IS NOT NULL THEN SELECT * INTO op FROM public.sandbox_billing_operations WHERE id=(p->>'operationId')::uuid FOR UPDATE; END IF;
 IF a.provider_subscription_id IS NULL THEN
  IF op.kind IS DISTINCT FROM 'checkout' OR op.organisation_id<>org OR op.interval<>p->>'interval' OR op.seats<>qty OR op.transaction_id IS DISTINCT FROM p->>'id' THEN RAISE EXCEPTION 'Order mismatch'; END IF;
 ELSE
  IF a.provider_subscription_id<>p->>'subscriptionId' OR a.customer_id<>p->>'customerId' OR a.interval<>p->>'interval' THEN RAISE EXCEPTION 'Agreement mismatch'; END IF;
 END IF;
 IF p->>'currency'<>'USD' OR qty NOT BETWEEN 2 AND 100000 OR (p->>'subtotal')::bigint<0 OR (p->>'total')::bigint<>(p->>'subtotal')::bigint+(p->>'tax')::bigint OR (p->>'refunded')::bigint NOT BETWEEN 0 AND (p->>'total')::bigint THEN RAISE EXCEPTION 'Invalid financial evidence'; END IF;
 SELECT * INTO oldtx FROM public.sandbox_billing_transactions WHERE provider_id=p->>'id';
 IF oldtx.organisation_id IS NOT NULL AND oldtx.organisation_id<>org THEN RAISE EXCEPTION 'Cross tenant payment'; END IF;
 IF oldtx.status='completed' AND p->>'status'<>'completed' THEN RETURN; END IF;
 IF oldtx.provider_id IS NOT NULL AND (oldtx.total<>(p->>'total')::bigint OR oldtx.seats<>qty OR oldtx.interval<>p->>'interval' OR oldtx.provider_subscription_id<>p->>'subscriptionId') THEN RAISE EXCEPTION 'Changed transaction identity'; END IF;
 INSERT INTO public.sandbox_billing_transactions(provider_id,organisation_id,provider_subscription_id,status,seats,interval,subtotal,tax,total,refunded,period_start,period_end)
 VALUES(p->>'id',org,p->>'subscriptionId',p->>'status',qty,p->>'interval',(p->>'subtotal')::bigint,(p->>'tax')::bigint,(p->>'total')::bigint,(p->>'refunded')::bigint,starting,ending)
 ON CONFLICT(provider_id) DO UPDATE SET status=EXCLUDED.status,refunded=greatest(sandbox_billing_transactions.refunded,EXCLUDED.refunded),updated_at=clock_timestamp();
 IF oldtx.provider_id IS NULL OR oldtx.refunded<(p->>'refunded')::bigint OR oldtx.status<>p->>'status' THEN INSERT INTO public.audit_events(scope,actor_user_id,organisation_id,action,target_type,target_id) VALUES('organisation',NULL,org,'billing.payment_observed','billing_account',a.id); END IF;
 IF p->>'status'<>'completed' THEN
  IF a.paid_until IS NOT NULL AND a.paid_until<=clock_timestamp() AND a.status='active' THEN
   UPDATE public.sandbox_billing_accounts SET status='past_due',recovery_until=paid_until+interval '7 days',version=version+1 WHERE id=a.id;
   UPDATE public.organisation_subscriptions SET status='past_due',version=version+1 WHERE organisation_id=org AND status='active';
  END IF; RETURN;
 END IF;
 -- A verified collection is always recorded above, including exceptions. Never fund
 -- extra capacity from a collection exceeding the owner's immutable USD ceiling.
 IF op.kind='increase' AND op.organisation_id=org AND op.seats=qty
    AND (op.transaction_id IS NULL OR op.transaction_id=p->>'id')
    AND (op.maximum_charge_minor IS NULL OR (p->>'total')::bigint>op.maximum_charge_minor) THEN
  IF op.reason_code IS DISTINCT FROM 'PRORATION_LIMIT_EXCEEDED' THEN
   UPDATE public.sandbox_billing_operations SET state='unknown',transaction_id=p->>'id',reason_code='PRORATION_LIMIT_EXCEEDED',updated_at=clock_timestamp() WHERE id=op.id;
   INSERT INTO public.audit_events(scope,actor_user_id,organisation_id,action,target_type,target_id,metadata)
   VALUES('organisation',NULL,org,'billing.proration_limit_exceeded','billing_operation',op.id,jsonb_build_object('reasonCode','PRORATION_LIMIT_EXCEEDED'));
  END IF;
  RETURN;
 END IF;
 IF starting IS NULL OR ending IS NULL OR ending<=starting OR starting>clock_timestamp() OR ending<=clock_timestamp() THEN RETURN; END IF;
 IF (p->>'refunded')::bigint>0 OR coalesce(oldtx.refunded,0)>0 THEN
  IF a.paid_until IS NOT NULL AND ending>=a.paid_until AND a.status IN('active','past_due') THEN
   UPDATE public.sandbox_billing_accounts SET status='suspended',version=version+1 WHERE id=a.id;
   UPDATE public.organisation_subscriptions SET status='suspended',version=version+1 WHERE organisation_id=org AND status IN('active','past_due');
  END IF; RETURN;
 END IF;
 IF p->>'providerStatus' IN('canceled','paused') THEN RETURN; END IF;
 IF a.status IN('cancelled','expired','suspended') OR (a.recovery_until IS NOT NULL AND a.recovery_until<clock_timestamp()) OR (a.cancel_at IS NOT NULL AND clock_timestamp()>=a.cancel_at) THEN RETURN; END IF;
 IF a.paid_until IS NOT NULL AND ending<a.paid_until THEN RETURN; END IF;
 IF a.paid_until IS NOT NULL AND starting>a.paid_until THEN RAISE EXCEPTION 'Coverage gap'; END IF;
 IF ending=a.paid_until THEN
  IF qty<a.seats THEN RETURN; END IF;
  IF qty>a.seats AND NOT EXISTS(SELECT FROM public.sandbox_billing_operations WHERE organisation_id=org AND kind='increase' AND seats=qty AND state IN('submitting','accepted','unknown') AND id::text=p->>'operationId') THEN RAISE EXCEPTION 'Unapproved increase'; END IF;
 ELSE
  IF a.paid_until IS NOT NULL AND qty<>coalesce(a.pending_seats,a.seats) THEN RAISE EXCEPTION 'Renewal capacity mismatch'; END IF;
 END IF;
 SELECT count(*) INTO occupied FROM public.organisation_memberships WHERE organisation_id=org AND status='active';
 IF occupied>qty THEN RAISE EXCEPTION 'Paid capacity below occupancy'; END IF;
 UPDATE public.sandbox_billing_accounts SET provider_subscription_id=p->>'subscriptionId',customer_id=p->>'customerId',status='active',paid_until=ending,seats=qty,recovery_until=NULL,
 pending_seats=CASE WHEN ending>a.paid_until THEN NULL ELSE pending_seats END,change_at=CASE WHEN ending>a.paid_until THEN NULL ELSE change_at END,
 version=version+CASE WHEN a.paid_until IS DISTINCT FROM ending OR a.seats<>qty OR a.status<>'active' THEN 1 ELSE 0 END,updated_at=clock_timestamp() WHERE id=a.id;
 UPDATE public.organisation_subscriptions SET status='active',seat_quantity=qty,version=version+1,updated_at=clock_timestamp() WHERE organisation_id=org AND (status<>'active' OR seat_quantity<>qty);
 UPDATE public.sandbox_billing_operations SET state='applied',transaction_id=p->>'id',updated_at=clock_timestamp() WHERE organisation_id=org AND id::text=p->>'operationId' AND kind IN('checkout','increase') AND (transaction_id IS NULL OR transaction_id=p->>'id');
 IF oldtx.provider_id IS NULL OR oldtx.refunded<(p->>'refunded')::bigint THEN INSERT INTO public.audit_events(scope,actor_user_id,organisation_id,action,target_type,target_id) VALUES('organisation',NULL,org,'billing.payment_verified','billing_account',a.id); END IF;
END $$;

--> statement-breakpoint
CREATE FUNCTION public.faip_sandbox_quote_rejected(p_id uuid,p_lease uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 PERFORM public.faip_sandbox_finish(p_id,p_lease,'failed',NULL);
 UPDATE public.sandbox_billing_operations SET reason_code='PRORATION_CONFIRMATION_REQUIRED' WHERE id=p_id AND lease_id=p_lease AND state='failed';
END $$;
--> statement-breakpoint
GRANT CREATE ON SCHEMA public TO faip_billing;
GRANT faip_billing TO CURRENT_USER;
ALTER FUNCTION public.faip_sandbox_quote_rejected(uuid,uuid) OWNER TO faip_billing;
REVOKE CREATE ON SCHEMA public FROM faip_billing;
REVOKE faip_billing FROM CURRENT_USER;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.faip_sandbox_quote_rejected(uuid,uuid) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.faip_sandbox_quote_rejected(uuid,uuid) TO faip_payments;

--> statement-breakpoint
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
GRANT CREATE ON SCHEMA public TO faip_billing;
GRANT faip_billing TO CURRENT_USER;
ALTER FUNCTION public.faip_sandbox_apply(jsonb) OWNER TO faip_billing;
ALTER FUNCTION public.faip_sandbox_request(uuid,text,text,integer,integer,uuid,integer) OWNER TO faip_billing;
REVOKE CREATE ON SCHEMA public FROM faip_billing;
REVOKE faip_billing FROM CURRENT_USER;
