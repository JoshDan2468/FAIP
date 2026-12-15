from pathlib import Path
r=Path.cwd()
def edit(f,a,b):
 p=r/f;s=p.read_text();assert a in s,(f,a[:90]);p.write_text(s.replace(a,b))
edit('apps/api/src/modules/engineering/routes.ts','jsonb_object_length(s.model_inputs) as provided_input_count','(select count(*)::int from jsonb_object_keys(s.model_inputs)) as provided_input_count')
edit('apps/api/src/modules/auth/better-auth.ts','persona: z.enum(["individual-engineer", "researcher", "organisation"]).optional(),','persona: z.enum(["individual-engineer", "researcher", "organisation"]).optional(),\n    onboardingKind: z.enum(["individual", "new-company", "existing-project"]).optional(),')
edit('apps/api/src/modules/auth/better-auth.ts','defaultValue: "individual",\n          input: false,','defaultValue: "individual",\n          input: true,')
edit('apps/api/src/modules/auth/better-auth.ts','required: row["onboarding_required"],','required: !row["profile_completed_at"],')
edit('apps/api/src/modules/auth/better-auth.ts','SELECT onboarding_required FROM users WHERE id=$1 FOR UPDATE','SELECT profile_completed_at FROM users WHERE id=$1 FOR UPDATE')
edit('apps/api/src/modules/auth/better-auth.ts','state.rows[0]?.onboarding_required === false','state.rows[0]?.profile_completed_at != null')
edit('apps/api/src/modules/auth/better-auth.ts',"WHERE id=$1 AND onboarding_required=true AND status='active' AND email_verified=true\n           AND email_verified_at IS NOT NULL AND length(btrim(display_name))>0", "WHERE id=$1 AND profile_completed_at IS NULL AND status='active' AND email_verified=true\n           AND email_verified_at IS NOT NULL AND length(btrim(display_name))>0")
edit('apps/api/src/modules/auth/better-auth.ts',"if (existing.rows[0]?.onboarding_required === false) {","if (existing.rows[0]?.profile_completed_at != null) {")
edit('apps/api/src/modules/auth/better-auth.ts','  return {\n    auth,','''  // Minimum setup is deliberately separate from professional enrichment. Never mark
  // an empty professional profile complete or grant a membership here.
  async function completeAccountSetup(identity: AuthenticatedIdentity) {
    if (identity.mfaEnabled && !identity.mfaVerifiedAt)
      throw new ApiError(403, "MFA_REQUIRED", "Verify your second factor first");
    const result = await database.pool.query(
      `UPDATE users SET onboarding_required=false,updated_at=CASE WHEN onboarding_required THEN now() ELSE updated_at END
       WHERE id=$1 AND status='active' AND email_verified=true AND email_verified_at IS NOT NULL
         AND length(btrim(display_name))>0 RETURNING onboarding_kind,persona`, [identity.userId],
    );
    if (!result.rowCount) throw new ApiError(403, "ACCOUNT_UNAVAILABLE", "An active verified account is required");
    const row = result.rows[0];
    return row.onboarding_kind === "existing-project" ? "invitation" as const
      : row.onboarding_kind === "new-company" || row.persona === "organisation" ? "company" as const
      : "individual" as const;
  }
  return {
    auth,''')
edit('apps/api/src/modules/auth/better-auth.ts','    completeProfile,\n','    completeProfile,\n    completeAccountSetup,\n')
edit('apps/api/src/modules/organisations/service.ts','    async leave(identity: AuthenticatedIdentity, org: string) {','''    async provisionPersonalWorkspace(identity: AuthenticatedIdentity) {
      return withIdentity(database, identity, async (db) => {
        await requireProfile(db, identity.userId);
        // Same lock as manual creation. Recheck after acquiring it, so a lost
        // response, concurrent tab or retry hours later cannot duplicate setup.
        await db.execute(sql`select pg_advisory_xact_lock(hashtextextended(${identity.userId},419))`);
        const existing = await db.execute(sql`select * from public.faip_my_workspaces(2,null::uuid)`);
        if (existing.rows.length) return z.string().uuid().parse(existing.rows[0].id);
        const [user] = await db.select({ name: users.displayName, kind: users.onboardingKind, persona: users.persona })
          .from(users).where(eq(users.id, identity.userId));
        if (!user || user.kind === "existing-project" || user.kind === "new-company" || user.persona === "organisation")
          throw new ApiError(409, "SETUP_KIND_MISMATCH", "Use your selected account setup");
        const name = `${user.name.slice(0, 180)}'s workspace`;
        const result = await db.execute(sql`select public.faip_create_workspace(
          ${name},'','','personal','','','','') as id`);
        return z.string().uuid().parse(result.rows[0]?.id);
      }, true);
    },
    async leave(identity: AuthenticatedIdentity, org: string) {''')
edit('apps/api/src/modules/organisations/pending-invitation.ts','import { ApiError } from "../../shared/errors.js";','import { ApiError } from "../../shared/errors.js";\nimport type { AuthIntegration } from "../auth/better-auth.js";')
edit('apps/api/src/modules/organisations/pending-invitation.ts','env: ServerEnv) {','env: ServerEnv, completeSetup?: AuthIntegration["completeAccountSetup"]) {')
edit('apps/api/src/modules/organisations/pending-invitation.ts','  router.post("/invitations/pending",','''  // Kept under the existing cookie path so even pre-M01 invitation cookies
  // reach this operation. A pending invitation must never trigger provisioning.
  router.post("/invitations/setup", async (req, res) => {
    parseRequest(z.object({}).strict(), req.body);
    const identity = await requireIdentity(auth, req);
    const pending = secret ? unseal(readCookie(req.headers.cookie), secret) : null;
    if (!completeSetup) throw new ApiError(503, "AUTH_UNAVAILABLE", "Account setup unavailable");
    const accountType = await completeSetup(identity);
    if (pending) return void res.json({ accountType, pendingInvitation: true, workspaceId: null });
    const existing = await service.list(identity, 2);
    const workspaceId = existing.items.length ? null
      : accountType === "individual" ? await service.provisionPersonalWorkspace(identity) : null;
    res.json({ accountType, pendingInvitation: false, workspaceId });
  });
  router.post("/invitations/pending",''')
edit('apps/api/src/app.ts','options.mailer ?? createMailer(options.env, logger), options.env));','options.mailer ?? createMailer(options.env, logger), options.env, options.authIntegration?.completeAccountSetup));')
# Setup gate is retained, but no longer misrepresents optional profile information.
for f in ['apps/api/src/database/context.ts','apps/api/src/modules/organisations/service.ts']:
 edit(f,'Complete your professional profile first','Complete your account setup first')
# Frontend signup persists both compatible existing fields, including invitation intent.
edit('apps/web/src/lib/auth-client.ts','    persona?: "individual-engineer" | "researcher" | "organisation";','    persona?: "individual-engineer" | "researcher" | "organisation";\n    onboardingKind?: "individual" | "new-company" | "existing-project";')
edit('apps/web/src/lib/auth-client.ts','    persona: input.persona,','    persona: input.persona,\n    onboardingKind: input.onboardingKind,')
# Full authorised list; never mistake a first page for the complete list.
edit('apps/web/src/lib/workspaces.ts','export const getServerOrganisations = createServerFn({ method: "GET" }).handler(async () =>\n  workspaceListSchema.parse(await read("/me/organisations?limit=50")),\n);','''export const getServerOrganisations = createServerFn({ method: "GET" }).handler(async () => {
  const items: ReturnType<typeof workspaceListSchema.parse>["items"] = [];
  const seen = new Set<string>();
  let after: string | null = null;
  do {
    const page = workspaceListSchema.parse(await read(`/me/organisations?limit=100${after ? `&after=${after}` : ""}`));
    items.push(...page.items);
    after = page.nextCursor;
    if (after && seen.has(after)) throw new Error("Workspace pagination did not advance");
    if (after) seen.add(after);
  } while (after);
  return { items, nextCursor: null };
});''')
