DO $$ BEGIN
 IF NOT EXISTS(SELECT FROM pg_roles WHERE rolname='faip_payments') THEN CREATE ROLE faip_payments NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS; END IF;
 REVOKE faip_payments FROM CURRENT_USER;
 IF EXISTS(SELECT FROM pg_roles WHERE rolname='faip_payments' AND (rolsuper OR rolbypassrls OR rolcanlogin OR rolinherit OR rolcreatedb OR rolcreaterole OR rolreplication)) OR EXISTS(SELECT FROM pg_auth_members WHERE member=(SELECT oid FROM pg_roles WHERE rolname='faip_payments')) OR EXISTS(SELECT FROM pg_class WHERE relowner=(SELECT oid FROM pg_roles WHERE rolname='faip_payments')) THEN RAISE EXCEPTION 'Unsafe payments role'; END IF;
END $$;
--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO faip_payments;
ALTER TABLE public.sandbox_billing_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sandbox_billing_accounts FORCE ROW LEVEL SECURITY;
ALTER TABLE public.sandbox_billing_operations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sandbox_billing_operations FORCE ROW LEVEL SECURITY;
ALTER TABLE public.sandbox_billing_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sandbox_billing_events FORCE ROW LEVEL SECURITY;
ALTER TABLE public.sandbox_billing_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sandbox_billing_transactions FORCE ROW LEVEL SECURITY;
GRANT SELECT,INSERT,UPDATE ON public.sandbox_billing_accounts,public.sandbox_billing_operations,public.sandbox_billing_events,public.sandbox_billing_transactions TO faip_billing;
CREATE POLICY sandbox_accounts_helper ON public.sandbox_billing_accounts TO faip_billing USING(true) WITH CHECK(true);
CREATE POLICY sandbox_operations_helper ON public.sandbox_billing_operations TO faip_billing USING(true) WITH CHECK(true);
CREATE POLICY sandbox_events_helper ON public.sandbox_billing_events TO faip_billing USING(true) WITH CHECK(true);
CREATE POLICY sandbox_transactions_helper ON public.sandbox_billing_transactions TO faip_billing USING(true) WITH CHECK(true);
GRANT SELECT ON public.sandbox_billing_accounts,public.sandbox_billing_operations,public.sandbox_billing_events,public.sandbox_billing_transactions TO faip_payments;
CREATE POLICY sandbox_accounts_worker ON public.sandbox_billing_accounts FOR SELECT TO faip_payments USING(true);
CREATE POLICY sandbox_operations_worker ON public.sandbox_billing_operations FOR SELECT TO faip_payments USING(true);
CREATE POLICY sandbox_events_worker ON public.sandbox_billing_events FOR SELECT TO faip_payments USING(true);
CREATE POLICY sandbox_transactions_worker ON public.sandbox_billing_transactions FOR SELECT TO faip_payments USING(true);
GRANT SELECT ON public.sandbox_billing_accounts,public.sandbox_billing_operations,public.sandbox_billing_transactions TO faip_runtime;
CREATE POLICY sandbox_accounts_tenant ON public.sandbox_billing_accounts FOR SELECT TO faip_runtime USING(public.faip_organisation_role(organisation_id) IS NOT NULL);
CREATE POLICY sandbox_operations_tenant ON public.sandbox_billing_operations FOR SELECT TO faip_runtime USING(public.faip_organisation_role(organisation_id) IS NOT NULL);
CREATE POLICY sandbox_transactions_tenant ON public.sandbox_billing_transactions FOR SELECT TO faip_runtime USING(public.faip_organisation_role(organisation_id) IS NOT NULL);
--> statement-breakpoint
GRANT SELECT(id,user_id,created_at,expires_at) ON public.auth_sessions TO faip_billing;
GRANT SELECT(session_id,user_id,verified_at) ON public.auth_mfa_sessions TO faip_billing;
GRANT SELECT(id,status,two_factor_enabled,email_verified_at) ON public.users TO faip_billing;
GRANT SELECT(user_id,verified) ON public.auth_two_factors TO faip_billing;
CREATE POLICY billing_session_proof ON public.auth_sessions FOR SELECT TO faip_billing USING(true);
CREATE POLICY billing_mfa_proof ON public.auth_mfa_sessions FOR SELECT TO faip_billing USING(true);
CREATE POLICY billing_user_proof ON public.users FOR SELECT TO faip_billing USING(true);
CREATE POLICY billing_factor_proof ON public.auth_two_factors FOR SELECT TO faip_billing USING(true);
CREATE POLICY sandbox_service_audit ON public.audit_events FOR INSERT TO faip_billing WITH CHECK(scope='organisation' AND (actor_user_id IS NULL OR (actor_user_id=nullif(current_setting('app.user_id',true),'')::uuid AND action='billing.command_requested')) AND action LIKE 'billing.%' AND target_type IN('billing_operation','billing_transaction','billing_account'));
--> statement-breakpoint
-- Preserve history: supersede the Phase7A function with a managed-account guard.
GRANT faip_billing TO CURRENT_USER;
ALTER FUNCTION public.faip_configure_subscription(uuid,uuid,integer,integer,boolean) OWNER TO CURRENT_USER;
ALTER FUNCTION public.faip_configure_subscription(uuid,uuid,integer,integer,boolean) RENAME TO faip_configure_subscription_7a;
REVOKE ALL ON FUNCTION public.faip_configure_subscription_7a(uuid,uuid,integer,integer,boolean) FROM faip_runtime;
CREATE FUNCTION public.faip_configure_subscription(p_org uuid,p_plan uuid,p_seats integer,p_expected integer,p_cancel boolean DEFAULT false) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 PERFORM 1 FROM public.organisations WHERE id=p_org FOR UPDATE;
 IF EXISTS(SELECT FROM public.sandbox_billing_accounts WHERE organisation_id=p_org) THEN RAISE EXCEPTION 'Managed billing account' USING ERRCODE='P0003'; END IF;
 RETURN public.faip_configure_subscription_7a(p_org,p_plan,p_seats,p_expected,p_cancel);
END $$;
--> statement-breakpoint
CREATE FUNCTION public.faip_sandbox_request(p_org uuid,p_kind text,p_interval text,p_seats integer,p_version integer,p_request uuid,p_max integer DEFAULT NULL) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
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
CREATE FUNCTION public.faip_sandbox_ingest(p_id text,p_type text,p_resource text,p_digest text,p_at timestamptz) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF p_id !~ '^evt_[a-z0-9]{26}$' OR p_resource !~ '^(txn|sub|adj)_[a-z0-9]{26}$' OR p_type !~ '^(transaction|subscription|adjustment)\.[a-z_]+$' OR p_at IS NULL THEN RAISE EXCEPTION 'Invalid event'; END IF;
 INSERT INTO public.sandbox_billing_events(event_id,event_type,resource_id,digest,occurred_at) VALUES(p_id,p_type,p_resource,p_digest,p_at) ON CONFLICT(event_id) DO NOTHING;
 IF EXISTS(SELECT FROM public.sandbox_billing_events WHERE event_id=p_id AND digest<>p_digest) THEN UPDATE public.sandbox_billing_events SET state='quarantined',reason_code='EVENT_CONFLICT' WHERE event_id=p_id; END IF;
END $$;
--> statement-breakpoint
CREATE FUNCTION public.faip_sandbox_claim(p_kind text,p_id text,p_lease uuid) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF p_kind='operation' THEN
 UPDATE public.sandbox_billing_operations SET state='submitting',lease_id=p_lease,lease_until=clock_timestamp()+interval '2 minutes',attempts=attempts+1 WHERE id=p_id::uuid AND state='queued';
 ELSE
 UPDATE public.sandbox_billing_events SET state='processing',lease_id=p_lease,lease_until=clock_timestamp()+interval '2 minutes',attempts=attempts+1 WHERE event_id=p_id AND ((state='pending' AND retry_at<=clock_timestamp()) OR (state='processing' AND lease_until<clock_timestamp()));
 END IF; RETURN FOUND;
END $$;
--> statement-breakpoint
CREATE FUNCTION public.faip_sandbox_finish(p_id uuid,p_lease uuid,p_state text,p_tx text,p_sub text DEFAULT NULL) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE op public.sandbox_billing_operations;
BEGIN
 SELECT * INTO op FROM public.sandbox_billing_operations WHERE id=p_id;
 PERFORM 1 FROM public.organisations WHERE id=op.organisation_id FOR UPDATE;
 SELECT * INTO op FROM public.sandbox_billing_operations WHERE id=p_id FOR UPDATE;
 IF op.state='applied' THEN RETURN; END IF;
 IF op.lease_id IS DISTINCT FROM p_lease OR op.lease_until<clock_timestamp() OR p_state NOT IN('accepted','unknown','failed') THEN RAISE EXCEPTION 'Stale command lease'; END IF;
 IF p_tx IS NOT NULL AND p_tx !~ '^txn_[a-z0-9]{26}$' THEN RAISE EXCEPTION 'Invalid reference'; END IF;
 UPDATE public.sandbox_billing_operations SET state=p_state,transaction_id=p_tx,updated_at=clock_timestamp() WHERE id=p_id;
 IF p_state='accepted' AND op.kind='decrease' THEN UPDATE public.sandbox_billing_accounts SET pending_seats=op.seats,change_at=paid_until,version=version+1 WHERE organisation_id=op.organisation_id; END IF;
 IF p_state='accepted' AND op.kind='cancel' THEN UPDATE public.sandbox_billing_accounts SET cancel_at=paid_until,version=version+1 WHERE organisation_id=op.organisation_id; END IF;
 INSERT INTO public.audit_events(scope,actor_user_id,organisation_id,action,target_type,target_id,metadata) VALUES('organisation',NULL,op.organisation_id,'billing.command_updated','billing_operation',op.id,jsonb_build_object('reasonCode',upper(p_state)));
END $$;
--> statement-breakpoint
CREATE FUNCTION public.faip_sandbox_event_result(p_id text,p_lease uuid,p_done boolean,p_reason text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 UPDATE public.sandbox_billing_events SET state=CASE WHEN p_done THEN 'done' WHEN attempts>=8 THEN 'quarantined' ELSE 'pending' END,reason_code=p_reason,retry_at=clock_timestamp()+interval '1 minute' * least(60,power(2,least(attempts,6))),updated_at=clock_timestamp() WHERE event_id=p_id AND lease_id=p_lease AND state='processing' AND lease_until>clock_timestamp();
 IF NOT FOUND THEN RAISE EXCEPTION 'Stale event lease'; END IF;
END $$;
--> statement-breakpoint
-- Admission ceiling for a scheduled decrease; no member is automatically removed.
CREATE FUNCTION public.faip_sandbox_seat_ceiling() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE cap integer;
BEGIN
 PERFORM 1 FROM public.organisations WHERE id=NEW.organisation_id FOR UPDATE;
 SELECT pending_seats INTO cap FROM public.sandbox_billing_accounts WHERE organisation_id=NEW.organisation_id;
 IF NEW.status='active' AND cap IS NOT NULL AND (SELECT count(*) FROM public.organisation_memberships WHERE organisation_id=NEW.organisation_id AND status='active')>cap THEN RAISE EXCEPTION 'Scheduled capacity' USING ERRCODE='P0003'; END IF; RETURN NULL;
END $$;
CREATE TRIGGER sandbox_seat_ceiling AFTER INSERT OR UPDATE ON public.organisation_memberships FOR EACH ROW EXECUTE FUNCTION public.faip_sandbox_seat_ceiling();
--> statement-breakpoint
ALTER TABLE public.billing_plan_versions DROP CONSTRAINT billing_version_limits;
ALTER TABLE public.billing_plan_versions ADD CONSTRAINT billing_version_limits CHECK(version>0 AND minimum_seats>0 AND (maximum_seats IS NULL OR maximum_seats>=minimum_seats) AND (plan_code<>'professional_team' OR minimum_seats>=2) AND (plan_code<>'free' OR (minimum_seats=1 AND maximum_seats IS NOT NULL AND maximum_seats=1)));
--> statement-breakpoint
CREATE FUNCTION public.faip_sandbox_apply(p jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE a public.sandbox_billing_accounts; op public.sandbox_billing_operations; org uuid; qty integer=(p->>'seats')::integer; ending timestamptz=(p->>'periodEnd')::timestamptz; starting timestamptz=(p->>'periodStart')::timestamptz; newstatus text; oldtx public.sandbox_billing_transactions; occupied integer;
BEGIN
 IF p->>'operationId' IS NOT NULL THEN SELECT * INTO op FROM public.sandbox_billing_operations WHERE id=(p->>'operationId')::uuid; END IF;
 SELECT organisation_id INTO org FROM public.sandbox_billing_accounts WHERE provider_subscription_id=p->>'subscriptionId';
 org=coalesce(org,op.organisation_id);
 IF org IS NULL THEN RAISE EXCEPTION 'Unmapped payment'; END IF;
 PERFORM 1 FROM public.organisations WHERE id=org FOR UPDATE;
 SELECT * INTO a FROM public.sandbox_billing_accounts WHERE organisation_id=org FOR UPDATE;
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
 IF oldtx.provider_id IS NULL OR oldtx.refunded<>(p->>'refunded')::bigint OR oldtx.status<>p->>'status' THEN INSERT INTO public.audit_events(scope,actor_user_id,organisation_id,action,target_type,target_id) VALUES('organisation',NULL,org,'billing.payment_observed','billing_account',a.id); END IF;
 IF p->>'status'<>'completed' THEN
  IF a.paid_until IS NOT NULL AND a.paid_until<=clock_timestamp() AND a.status='active' THEN
   UPDATE public.sandbox_billing_accounts SET status='past_due',recovery_until=paid_until+interval '7 days',version=version+1 WHERE id=a.id;
   UPDATE public.organisation_subscriptions SET status='past_due',version=version+1 WHERE organisation_id=org AND status='active';
  END IF; RETURN;
 END IF;
 IF starting IS NULL OR ending IS NULL OR ending<=starting OR starting>clock_timestamp() OR ending<=clock_timestamp() THEN RETURN; END IF;
 IF (p->>'refunded')::bigint>0 OR coalesce(oldtx.refunded,0)>0 THEN
  IF a.paid_until IS NOT NULL AND ending>=a.paid_until AND a.status IN('active','past_due') THEN
   UPDATE public.sandbox_billing_accounts SET status='suspended',version=version+1 WHERE id=a.id;
   UPDATE public.organisation_subscriptions SET status='suspended',version=version+1 WHERE organisation_id=org AND status IN('active','past_due');
  END IF; RETURN;
 END IF;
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
 UPDATE public.sandbox_billing_operations SET state='applied',transaction_id=p->>'id',updated_at=clock_timestamp() WHERE organisation_id=org AND id::text=p->>'operationId' AND kind IN('checkout','increase');
 IF oldtx.provider_id IS NULL OR oldtx.refunded<>(p->>'refunded')::bigint THEN INSERT INTO public.audit_events(scope,actor_user_id,organisation_id,action,target_type,target_id) VALUES('organisation',NULL,org,'billing.payment_verified','billing_account',a.id); END IF;
END $$;
--> statement-breakpoint
CREATE FUNCTION public.faip_sandbox_observe(p jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE a public.sandbox_billing_accounts; nextstatus text;
BEGIN
 SELECT * INTO a FROM public.sandbox_billing_accounts WHERE provider_subscription_id=p->>'id';
 IF NOT FOUND THEN RAISE EXCEPTION 'Unmapped agreement'; END IF;
 PERFORM 1 FROM public.organisations WHERE id=a.organisation_id FOR UPDATE;
 SELECT * INTO a FROM public.sandbox_billing_accounts WHERE id=a.id FOR UPDATE;
 IF a.observed_at IS NOT NULL AND a.observed_at>(p->>'updatedAt')::timestamptz THEN RETURN; END IF;
 nextstatus=a.status;
 IF p->>'status'='canceled' THEN nextstatus='cancelled';
 ELSIF p->>'status'='paused' THEN nextstatus='suspended';
 ELSIF a.paid_until<=clock_timestamp() AND a.status IN('active','past_due') THEN
  nextstatus=CASE WHEN clock_timestamp()>a.paid_until+interval '7 days' THEN 'expired' ELSE 'past_due' END;
 END IF;
 IF a.status<>nextstatus OR a.cancel_at IS DISTINCT FROM coalesce((p->>'cancelAt')::timestamptz,a.cancel_at) THEN
  INSERT INTO public.audit_events(scope,actor_user_id,organisation_id,action,target_type,target_id,metadata) VALUES('organisation',NULL,a.organisation_id,'billing.agreement_observed','billing_account',a.id,jsonb_build_object('reasonCode',upper(nextstatus)));
 END IF;
 UPDATE public.sandbox_billing_accounts SET observed_at=(p->>'updatedAt')::timestamptz,status=nextstatus,cancel_at=coalesce((p->>'cancelAt')::timestamptz,cancel_at),recovery_until=CASE WHEN nextstatus='past_due' THEN paid_until+interval '7 days' ELSE recovery_until END,version=version+CASE WHEN status<>nextstatus OR cancel_at IS DISTINCT FROM coalesce((p->>'cancelAt')::timestamptz,cancel_at) THEN 1 ELSE 0 END WHERE id=a.id;
 UPDATE public.organisation_subscriptions SET status=nextstatus,version=version+1 WHERE organisation_id=a.organisation_id AND status<>nextstatus AND nextstatus IN('cancelled','suspended','past_due','expired') AND status IN('active','past_due','pending_activation');
END $$;
--> statement-breakpoint
-- Function ownership and callable surfaces are explicit; worker never owns tables.
GRANT CREATE ON SCHEMA public TO faip_billing;
GRANT faip_billing TO CURRENT_USER;
ALTER FUNCTION public.faip_configure_subscription(uuid,uuid,integer,integer,boolean) OWNER TO faip_billing;
ALTER FUNCTION public.faip_configure_subscription_7a(uuid,uuid,integer,integer,boolean) OWNER TO faip_billing;
ALTER FUNCTION public.faip_sandbox_request(uuid,text,text,integer,integer,uuid,integer) OWNER TO faip_billing;
ALTER FUNCTION public.faip_sandbox_ingest(text,text,text,text,timestamptz) OWNER TO faip_billing;
ALTER FUNCTION public.faip_sandbox_claim(text,text,uuid) OWNER TO faip_billing;
ALTER FUNCTION public.faip_sandbox_finish(uuid,uuid,text,text,text) OWNER TO faip_billing;
ALTER FUNCTION public.faip_sandbox_event_result(text,uuid,boolean,text) OWNER TO faip_billing;
ALTER FUNCTION public.faip_sandbox_apply(jsonb) OWNER TO faip_billing;
ALTER FUNCTION public.faip_sandbox_observe(jsonb) OWNER TO faip_billing;
ALTER FUNCTION public.faip_sandbox_seat_ceiling() OWNER TO faip_billing;
REVOKE CREATE ON SCHEMA public FROM faip_billing;
REVOKE faip_billing FROM CURRENT_USER;
REVOKE ALL ON FUNCTION public.faip_configure_subscription(uuid,uuid,integer,integer,boolean),public.faip_sandbox_request(uuid,text,text,integer,integer,uuid,integer),public.faip_sandbox_ingest(text,text,text,text,timestamptz),public.faip_sandbox_claim(text,text,uuid),public.faip_sandbox_finish(uuid,uuid,text,text,text),public.faip_sandbox_event_result(text,uuid,boolean,text),public.faip_sandbox_apply(jsonb),public.faip_sandbox_observe(jsonb),public.faip_sandbox_seat_ceiling() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.faip_configure_subscription(uuid,uuid,integer,integer,boolean),public.faip_sandbox_request(uuid,text,text,integer,integer,uuid,integer) TO faip_runtime;
GRANT EXECUTE ON FUNCTION public.faip_sandbox_ingest(text,text,text,text,timestamptz),public.faip_sandbox_claim(text,text,uuid),public.faip_sandbox_finish(uuid,uuid,text,text,text),public.faip_sandbox_event_result(text,uuid,boolean,text),public.faip_sandbox_apply(jsonb),public.faip_sandbox_observe(jsonb) TO faip_payments;
--> statement-breakpoint
CREATE FUNCTION public.faip_sandbox_expire_leases() RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
 UPDATE public.sandbox_billing_operations SET state='unknown',reason_code='INTERRUPTED_COMMAND' WHERE state='submitting' AND lease_until<clock_timestamp()
$$;
GRANT CREATE ON SCHEMA public TO faip_billing;
GRANT faip_billing TO CURRENT_USER;
ALTER FUNCTION public.faip_sandbox_expire_leases() OWNER TO faip_billing;
REVOKE CREATE ON SCHEMA public FROM faip_billing;
REVOKE faip_billing FROM CURRENT_USER;
REVOKE ALL ON FUNCTION public.faip_sandbox_expire_leases() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.faip_sandbox_expire_leases() TO faip_payments;
--> statement-breakpoint
CREATE FUNCTION public.faip_sandbox_reconcile_receipt(p_org uuid,p_ok boolean) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
 INSERT INTO public.audit_events(scope,actor_user_id,organisation_id,action,target_type,target_id,metadata)
 SELECT 'organisation',NULL,organisation_id,'billing.reconciled','billing_account',id,jsonb_build_object('outcome',CASE WHEN p_ok THEN 'success' ELSE 'denied' END,'reasonCode',CASE WHEN p_ok THEN 'VERIFIED' ELSE 'RECONCILIATION_DEFERRED' END) FROM public.sandbox_billing_accounts WHERE organisation_id=p_org
$$;
GRANT CREATE ON SCHEMA public TO faip_billing;
GRANT faip_billing TO CURRENT_USER;
ALTER FUNCTION public.faip_sandbox_reconcile_receipt(uuid,boolean) OWNER TO faip_billing;
REVOKE CREATE ON SCHEMA public FROM faip_billing;
REVOKE faip_billing FROM CURRENT_USER;
REVOKE ALL ON FUNCTION public.faip_sandbox_reconcile_receipt(uuid,boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.faip_sandbox_reconcile_receipt(uuid,boolean) TO faip_payments;
--> statement-breakpoint
CREATE FUNCTION public.faip_sandbox_checkout_outcome(p_op uuid,p_tx text,p_status text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE op public.sandbox_billing_operations;
BEGIN
 SELECT * INTO op FROM public.sandbox_billing_operations WHERE id=p_op AND kind='checkout';
 IF p_tx !~ '^txn_[a-z0-9]{26}$' OR p_status NOT IN('draft','ready','billed','paid','past_due','canceled','completed') THEN RAISE EXCEPTION 'Invalid checkout observation'; END IF;
 IF NOT FOUND OR (op.transaction_id IS NOT NULL AND op.transaction_id<>p_tx) THEN RETURN; END IF;
 PERFORM 1 FROM public.organisations WHERE id=op.organisation_id FOR UPDATE;
 IF EXISTS(SELECT FROM public.sandbox_billing_accounts WHERE organisation_id=op.organisation_id AND provider_subscription_id IS NOT NULL) THEN RETURN; END IF;
 IF p_status='canceled' THEN
  UPDATE public.sandbox_billing_operations SET state='failed',reason_code='CHECKOUT_CANCELLED',transaction_id=p_tx WHERE id=p_op;
  UPDATE public.sandbox_billing_accounts SET status='cancelled',version=version+1 WHERE organisation_id=op.organisation_id AND status='pending_activation';
  UPDATE public.organisation_subscriptions SET status='cancelled',version=version+1 WHERE organisation_id=op.organisation_id AND status='pending_activation';
 ELSE
  UPDATE public.sandbox_billing_operations SET transaction_id=p_tx,state=CASE WHEN state IN('unknown','submitting') THEN 'accepted' ELSE state END,reason_code=CASE WHEN p_status='past_due' THEN 'PAYMENT_FAILED' ELSE 'PAYMENT_PENDING' END WHERE id=p_op;
 END IF;
END $$;
GRANT CREATE ON SCHEMA public TO faip_billing;
GRANT faip_billing TO CURRENT_USER;
ALTER FUNCTION public.faip_sandbox_checkout_outcome(uuid,text,text) OWNER TO faip_billing;
REVOKE CREATE ON SCHEMA public FROM faip_billing;
REVOKE faip_billing FROM CURRENT_USER;
REVOKE ALL ON FUNCTION public.faip_sandbox_checkout_outcome(uuid,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.faip_sandbox_checkout_outcome(uuid,text,text) TO faip_payments;


