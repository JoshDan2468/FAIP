-- Narrow reporting function owner. Never granted to a runtime/identity login.
DO $$ BEGIN
 IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='faip_reporting') THEN
  CREATE ROLE faip_reporting NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
 END IF;
 REVOKE faip_reporting FROM CURRENT_USER;
 IF EXISTS (SELECT FROM pg_roles WHERE rolname='faip_reporting' AND (rolsuper OR rolbypassrls OR rolcanlogin OR rolcreaterole OR rolcreatedb OR rolinherit OR rolreplication))
 THEN RAISE EXCEPTION 'Unsafe reporting role attributes'; END IF;
 IF EXISTS(SELECT 1 FROM pg_auth_members m WHERE
   (m.roleid=(SELECT oid FROM pg_roles WHERE rolname='faip_reporting') AND
    (m.member<>(SELECT oid FROM pg_roles WHERE rolname=current_user) OR NOT(m.admin_option AND NOT m.inherit_option AND NOT m.set_option)))
   OR m.member=(SELECT oid FROM pg_roles WHERE rolname='faip_reporting'))
 THEN RAISE EXCEPTION 'Unsafe reporting role membership'; END IF;
 IF EXISTS(SELECT 1 FROM pg_class WHERE relowner=(SELECT oid FROM pg_roles WHERE rolname='faip_reporting'))
 THEN RAISE EXCEPTION 'Unsafe reporting role relation ownership'; END IF;
 IF EXISTS(SELECT 1 FROM pg_namespace WHERE nspowner=(SELECT oid FROM pg_roles WHERE rolname='faip_reporting'))
 THEN RAISE EXCEPTION 'Unsafe reporting role schema ownership'; END IF;
END $$;
--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO faip_reporting;
GRANT SELECT(id,display_name,email,status,email_verified_at,created_at) ON public.users TO faip_reporting;
GRANT SELECT(id,name,status,created_at) ON public.organisations TO faip_reporting;
GRANT SELECT(id,organisation_id,user_id,role,status) ON public.organisation_memberships TO faip_reporting;
GRANT SELECT(user_id,revoked_at) ON public.platform_administrators TO faip_reporting;
GRANT SELECT(id,scope,actor_user_id,organisation_id,action,target_type,target_id,occurred_at,metadata) ON public.audit_events TO faip_reporting;
GRANT INSERT ON public.audit_events TO faip_reporting;
CREATE POLICY reporting_users ON public.users FOR SELECT TO faip_reporting USING(true);
CREATE POLICY reporting_organisations ON public.organisations FOR SELECT TO faip_reporting USING(true);
CREATE POLICY reporting_memberships ON public.organisation_memberships FOR SELECT TO faip_reporting USING(true);
CREATE POLICY reporting_grants ON public.platform_administrators FOR SELECT TO faip_reporting USING(true);
CREATE POLICY reporting_audit ON public.audit_events FOR SELECT TO faip_reporting USING(true);
CREATE POLICY reporting_read_receipt ON public.audit_events FOR INSERT TO faip_reporting WITH CHECK(
 scope='platform' AND organisation_id IS NULL AND action='admin.report.read' AND target_type='report'
 AND actor_user_id=nullif(current_setting('app.user_id',true),'')::uuid);
--> statement-breakpoint
CREATE FUNCTION public.faip_require_reporter() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE signed_at timestamptz;
BEGIN
 signed_at=nullif(current_setting('app.admin_authenticated_at',true),'')::timestamptz;
 IF signed_at IS NULL OR signed_at>clock_timestamp() OR clock_timestamp()-signed_at>interval '5 minutes'
 OR NOT EXISTS(SELECT 1 FROM public.users u JOIN public.platform_administrators g ON g.user_id=u.id
 WHERE u.id=nullif(current_setting('app.user_id',true),'')::uuid AND u.status='active' AND u.email_verified_at IS NOT NULL AND g.revoked_at IS NULL)
 THEN RAISE EXCEPTION 'Platform reporting denied' USING ERRCODE='42501'; END IF;
END $$;
--> statement-breakpoint
CREATE FUNCTION public.faip_admin_report(p_report text,p_options jsonb,p_request uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE result jsonb; snapshot_at timestamptz=statement_timestamp(); window_start timestamptz=statement_timestamp()-interval '720 hours';
 p_page integer=greatest(1,least(coalesce((p_options->>'page')::integer,1),10000));
 p_size integer=greatest(1,least(coalesce((p_options->>'size')::integer,25),50));
 p_q text=lower(left(coalesce(p_options->>'q',''),100)); p_status text=coalesce(p_options->>'status','all');
 p_sort text=coalesce(p_options->>'sort','createdAt'); p_direction text=coalesce(p_options->>'direction','desc');
BEGIN
 PERFORM public.faip_require_reporter();
 IF p_request IS NULL THEN RAISE EXCEPTION 'Request correlation required' USING ERRCODE='42501'; END IF;
 IF p_report='overview' THEN
  SELECT jsonb_build_object('asOf',snapshot_at,'windowStart',window_start,
   'totalUsers',(SELECT count(*) FROM public.users),
   'verifiedUsers',(SELECT count(*) FROM public.users WHERE email_verified_at IS NOT NULL),
   'totalOrganisations',(SELECT count(*) FROM public.organisations),
   'activeOrganisations',(SELECT count(*) FROM public.organisations WHERE status='active'),
   'memberships',(SELECT count(*) FROM public.organisation_memberships),
   'activeMemberships',(SELECT count(*) FROM public.organisation_memberships WHERE status='active'),
   'newRegistrations',(SELECT count(*) FROM public.users WHERE created_at>=window_start AND created_at<=snapshot_at),
   'recentActivity',coalesce((SELECT jsonb_agg(jsonb_build_object('id',a.id,'action',a.action,'organisationId',a.organisation_id,'occurredAt',a.occurred_at) ORDER BY a.occurred_at DESC,a.id DESC)
    FROM (SELECT id,action,organisation_id,occurred_at FROM public.audit_events WHERE scope='organisation' AND occurred_at>=window_start AND occurred_at<=snapshot_at ORDER BY occurred_at DESC,id DESC LIMIT 10) a),'[]'::jsonb)) INTO result;
 ELSIF p_report='users' THEN
  WITH filtered AS MATERIALIZED(SELECT id,display_name,email,status,email_verified_at,created_at FROM public.users
   WHERE (p_status='all' OR status::text=p_status) AND (p_q='' OR strpos(lower(display_name),p_q)>0 OR strpos(lower(email),p_q)>0 OR id::text=p_q)
   AND (coalesce(p_options->>'verified','all')='all' OR ((p_options->>'verified')='yes' AND email_verified_at IS NOT NULL) OR ((p_options->>'verified')='no' AND email_verified_at IS NULL))),
  paged AS(SELECT * FROM filtered ORDER BY
   CASE WHEN p_sort='createdAt' AND p_direction='asc' THEN created_at END ASC,
   CASE WHEN p_sort='createdAt' AND p_direction='desc' THEN created_at END DESC,
   CASE WHEN p_sort!='createdAt' AND p_direction='asc' THEN CASE p_sort WHEN 'name' THEN lower(display_name) WHEN 'email' THEN lower(email) WHEN 'status' THEN status::text END END ASC,
   CASE WHEN p_sort!='createdAt' AND p_direction='desc' THEN CASE p_sort WHEN 'name' THEN lower(display_name) WHEN 'email' THEN lower(email) WHEN 'status' THEN status::text END END DESC,id ASC LIMIT p_size OFFSET (p_page-1)*p_size)
  SELECT jsonb_build_object('asOf',snapshot_at,'page',p_page,'size',p_size,'total',(SELECT count(*) FROM filtered),'items',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'displayName',display_name,'email',email,'status',status,'verified',email_verified_at IS NOT NULL,'createdAt',created_at,'lastActivityAt',NULL)) FROM paged),'[]'::jsonb)) INTO result;
 ELSIF p_report='organisations' THEN
  WITH filtered AS MATERIALIZED(SELECT id,name,status,created_at FROM public.organisations WHERE (p_status='all' OR status::text=p_status) AND (p_q='' OR strpos(lower(name),p_q)>0 OR id::text=p_q)),
  paged AS(SELECT * FROM filtered ORDER BY
   CASE WHEN p_sort='createdAt' AND p_direction='asc' THEN created_at END ASC,
   CASE WHEN p_sort='createdAt' AND p_direction='desc' THEN created_at END DESC,
   CASE WHEN p_sort!='createdAt' AND p_direction='asc' THEN CASE p_sort WHEN 'name' THEN lower(name) WHEN 'status' THEN status::text END END ASC,
   CASE WHEN p_sort!='createdAt' AND p_direction='desc' THEN CASE p_sort WHEN 'name' THEN lower(name) WHEN 'status' THEN status::text END END DESC,id ASC LIMIT p_size OFFSET (p_page-1)*p_size)
  SELECT jsonb_build_object('asOf',snapshot_at,'page',p_page,'size',p_size,'total',(SELECT count(*) FROM filtered),'items',coalesce((SELECT jsonb_agg(jsonb_build_object('id',o.id,'name',o.name,'status',o.status,'createdAt',o.created_at,
   'memberCount',(SELECT count(*) FROM public.organisation_memberships m WHERE m.organisation_id=o.id AND m.status='active'),
   'ownerCount',(SELECT count(*) FROM public.organisation_memberships m WHERE m.organisation_id=o.id AND m.status='active' AND m.role='owner'),
   'ownerSummary',(SELECT u.display_name FROM public.organisation_memberships m JOIN public.users u ON u.id=m.user_id WHERE m.organisation_id=o.id AND m.status='active' AND m.role='owner' ORDER BY m.id LIMIT 1))) FROM paged o),'[]'::jsonb)) INTO result;
 ELSIF p_report='audit' THEN
  WITH filtered AS MATERIALIZED(SELECT id,action,scope,actor_user_id,organisation_id,target_type,target_id,occurred_at,metadata->>'requestId' AS request_id FROM public.audit_events
   WHERE (coalesce(p_options->>'scope','all')='all' OR scope= p_options->>'scope')
   AND (coalesce(p_options->>'action','')='' OR action=p_options->>'action')
   AND (nullif(p_options->>'organisationId','') IS NULL OR organisation_id=(p_options->>'organisationId')::uuid)),
  paged AS(SELECT * FROM filtered ORDER BY occurred_at DESC,id DESC LIMIT p_size OFFSET (p_page-1)*p_size)
  SELECT jsonb_build_object('asOf',snapshot_at,'page',p_page,'size',p_size,'total',(SELECT count(*) FROM filtered),'items',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'action',action,'scope',scope,'actorUserId',actor_user_id,'organisationId',organisation_id,'targetType',target_type,'targetId',target_id,'occurredAt',occurred_at,'requestId',request_id)) FROM paged),'[]'::jsonb)) INTO result;
 ELSIF p_report='health' THEN
  result=jsonb_build_object('database','ok');
 ELSE RAISE EXCEPTION 'Unknown report' USING ERRCODE='42501'; END IF;
 -- A reporting read commits only with its immutable, sanitized receipt.
 INSERT INTO public.audit_events(scope,actor_user_id,action,target_type,metadata)
 VALUES('platform',nullif(current_setting('app.user_id',true),'')::uuid,'admin.report.read','report',jsonb_build_object('requestId',p_request::text,'outcome','success','reasonCode',upper(p_report)));
 RETURN result;
END $$;
--> statement-breakpoint
GRANT CREATE ON SCHEMA public TO faip_reporting;
GRANT faip_reporting TO CURRENT_USER;
ALTER FUNCTION public.faip_require_reporter() OWNER TO faip_reporting;
ALTER FUNCTION public.faip_admin_report(text,jsonb,uuid) OWNER TO faip_reporting;
REVOKE CREATE ON SCHEMA public FROM faip_reporting;
REVOKE faip_reporting FROM CURRENT_USER;
REVOKE ALL ON FUNCTION public.faip_require_reporter(),public.faip_admin_report(text,jsonb,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.faip_admin_report(text,jsonb,uuid) TO faip_runtime;
