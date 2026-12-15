from pathlib import Path
r=Path.cwd()
def edit(f,a,b):
 p=r/f;s=p.read_text();assert a in s,(f,a[:70]);p.write_text(s.replace(a,b))
edit('apps/web/src/routes/signup.tsx','import { useRef, useState }','import { useEffect, useRef, useState }')
edit('apps/web/src/routes/signup.tsx','import { AuthenticationError, signUp } from "@/lib/auth-client";','import { AuthenticationError, signUp } from "@/lib/auth-client";\nimport { getPendingInvitation } from "@/lib/pending-invitation";')
edit('apps/web/src/routes/signup.tsx','  beforeLoad: redirectAuthenticatedUser,','  beforeLoad: redirectAuthenticatedUser,\n  validateSearch: (input: Record<string, unknown>) => ({ type: input["type"] === "company" ? "company" as const : undefined }),')
edit('apps/web/src/routes/signup.tsx','  const [error, setError] = useState("");','''  const [error, setError] = useState("");
  const [accountType, setAccountType] = useState<"individual" | "company" | null>(null);
  const [invited, setInvited] = useState(false);
  const [checking, setChecking] = useState(true);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setChecking(true);
    setError("");
    void getPendingInvitation().then((pending) => {
      if (!active) return;
      setInvited(pending.pending);
      let remembered: string | null = null;
      try { remembered = sessionStorage.getItem("faip.registrationType"); } catch { /* Optional draft hint. */ }
      const type = new URLSearchParams(window.location.search).get("type");
      setAccountType(pending.pending || type === "company" ? "company"
        : remembered === "individual" || remembered === "company" ? remembered : null);
    }).catch(() => {
      if (active) setError("Unable to check registration context. Please retry before continuing.");
    }).finally(() => { if (active) setChecking(false); });
    return () => { active = false; };
  }, [retry]);
  function choose(type: "individual" | "company") {
    setAccountType(type);
    try { sessionStorage.setItem("faip.registrationType", type); } catch { /* Persisted at signup. */ }
  }''')
edit('apps/web/src/routes/signup.tsx','  return (\n    <AuthShell','''  if (checking || (!accountType && error)) return (
    <AuthShell><h1 className="text-2xl font-semibold">Create your account</h1>
      {checking ? <p role="status" className="mt-4">Checking registration context…</p>
        : <><p role="alert" className="mt-4">{error}</p><Button className="mt-4" onClick={() => setRetry((value) => value + 1)}>Try again</Button></>}
    </AuthShell>
  );
  if (!accountType) return (
    <AuthShell footer={<Link to="/login">Already have an account? Sign in</Link>}>
      <div className="auth-form-heading"><h1>Choose your account type</h1><p>Start with your own workspace or create a workspace for your company.</p></div>
      <div className="mt-6 grid gap-4">
        <Button variant="outline" className="h-auto whitespace-normal p-5 text-left" onClick={() => choose("individual")}>Individual — your personal engineering workspace</Button>
        <Button variant="outline" className="h-auto whitespace-normal p-5 text-left" onClick={() => choose("company")}>Company — create a workspace for your team</Button>
      </div>
    </AuthShell>
  );
  return (
    <AuthShell''')
edit('apps/web/src/routes/signup.tsx','<p>Create your sign-in, verify your email, then set up your engineering workspace.</p>','''<p>{invited ? "Company registration · join your invited team" : accountType === "company" ? "Company registration · set up your company after verification" : "Individual registration · your personal workspace is created after sign-in"}</p>
        {!invited && <button type="button" className="mt-3 text-sm underline" onClick={() => setAccountType(null)}>Change account type</button>}''')
edit('apps/web/src/routes/signup.tsx','              password: String(form.get("password") ?? ""),','''              password: String(form.get("password") ?? ""),
              persona: accountType === "company" ? "organisation" : "individual-engineer",
              onboardingKind: invited ? "existing-project" : accountType === "company" ? "new-company" : "individual",''')
edit('apps/web/src/routes/signup.tsx','            sessionStorage.setItem(\n              "faip.verificationEmail",\n              String(form.get("email")).trim().toLowerCase(),\n            );','''            try {
              sessionStorage.setItem("faip.verificationEmail", String(form.get("email")).trim().toLowerCase());
              sessionStorage.setItem("faip.registrationType", accountType);
            } catch { /* Verification supports entering the registered email directly. */ }''')
edit('apps/web/src/routes/register-company.tsx','throw redirect({ to: "/signup" });','throw redirect({ to: "/signup", search: { type: "company" } });')
(r/'apps/web/src/routes/onboarding.tsx').write_text('''import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link, redirect, useRouter } from "@tanstack/react-router";
import { z } from "zod";
import { AuthShell } from "@/components/auth/AuthShell";
import { WorkspaceCreateForm } from "@/components/app/WorkspaceCreateForm";
import { Button } from "@/components/ui/button";
import { getServerSession } from "@/lib/session";
import { workspaceRequest } from "@/lib/workspace-client";
import { signOut } from "@/lib/auth-client";

export const Route = createFileRoute("/onboarding")({
  beforeLoad: async () => {
    const user = await getServerSession();
    if (!user) throw redirect({ to: "/login" });
    return { user };
  },
  head: () => ({ meta: [{ title: "Account setup — FAIP" }, { name: "robots", content: "noindex, nofollow" }] }),
  component: Onboarding,
});
const setupSchema = z.object({ accountType: z.enum(["individual", "company", "invitation"]), pendingInvitation: z.boolean(), workspaceId: z.string().uuid().nullable() });
function Onboarding() {
  const router = useRouter();
  const [state, setState] = useState<"loading" | "company" | "invitation" | "error">("loading");
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [signingOut, setSigningOut] = useState(false);
  const logoutPending = useRef(false);
  useEffect(() => {
    let active = true;
    setState("loading");
    setError("");
    void workspaceRequest("/invitations/setup", setupSchema, "POST", {}).then(async (setup) => {
      if (!active) return;
      router.options.context.queryClient.clear();
      await router.invalidate();
      if (!active) return;
      if (setup.pendingInvitation) {
        await router.navigate({ to: "/accept-invitation", search: { organisationId: "" } });
      } else if (setup.workspaceId) {
        await router.navigate({ to: "/app/workspaces/$organisationId", params: { organisationId: setup.workspaceId } });
      } else {
        // Actual memberships, including invited memberships, outrank registration intent.
        const { getServerOrganisations } = await import("@/lib/workspaces");
        const workspaces = await getServerOrganisations();
        if (!active) return;
        if (workspaces.items.length) await router.navigate({ to: "/app" });
        else setState(setup.accountType === "invitation" ? "invitation" : "company");
      }
    }).catch((cause: unknown) => {
      if (active) { setError(cause instanceof Error ? cause.message : "Unable to finish account setup."); setState("error"); }
    });
    return () => { active = false; };
  }, [router, retry]);
  return <AuthShell wide footer={<Button variant="ghost" disabled={signingOut} onClick={async () => {
    if (logoutPending.current) return;
    logoutPending.current = true; setSigningOut(true); setError("");
    try { await signOut(); router.options.context.queryClient.clear(); await router.invalidate(); await router.navigate({ to: "/login" }); }
    catch { setError("Unable to sign out. Please try again."); }
    finally { logoutPending.current = false; setSigningOut(false); }
  }}>{signingOut ? "Signing out…" : "Sign out"}</Button>}>
    <div className="auth-form-heading"><h1>{state === "company" ? "Set up your company workspace" : state === "invitation" ? "Join your company" : "Preparing your workspace"}</h1>
      <p>{state === "company" ? "Add the required company details. Professional profile information can be added later." : state === "invitation" ? "Reopen the invitation sent to your verified email. No unrelated workspace will be created." : "We are securely checking your account and existing workspaces."}</p>
    </div>
    {error && <p role="alert" className="mt-5 text-destructive">{error}</p>}
    {state === "loading" && <p role="status" className="mt-5">Opening your workspace…</p>}
    {state === "error" && <Button className="mt-5" onClick={() => setRetry((value) => value + 1)}>Try again</Button>}
    {state === "company" && <WorkspaceCreateForm kind="company" initialSetup onCreated={async (organisationId) => {
      router.options.context.queryClient.clear(); await router.invalidate();
      await router.navigate({ to: "/app/workspaces/$organisationId", params: { organisationId } });
    }} />}
    {state === "invitation" && <p className="mt-5"><Link to="/accept-invitation" search={{ organisationId: "" }} className="underline">Check saved invitation</Link></p>}
  </AuthShell>;
}
''')
# Existing profile page now permits optional enrichment without losing old fields.
p=r/'apps/api/src/modules/auth/better-auth.ts';s=p.read_text();start=s.index('      if (!input.jobTitle || !input.discipline || !input.country || !input.intendedUse) {');end=s.index('      const result = await client.query(',start);s=s[:start]+s[end:];p.write_text(s)
p=r/'apps/web/src/components/auth/ProfessionalProfileForm.tsx';s=p.read_text();s=s.replace('            required\n','            required={!editing}\n');s=s.replace('Full name <span aria-hidden="true">*</span>','Full name <span aria-hidden="true">*</span>');# full name always required
s=s.replace('name="fullName"','name="fullName"')
s=s.replace('Professional title <span aria-hidden="true">*</span>','Professional title {editing ? "(optional)" : <span aria-hidden="true">*</span>}').replace('Engineering discipline <span aria-hidden="true">*</span>','Engineering discipline {editing ? "(optional)" : <span aria-hidden="true">*</span>}').replace('Country <span aria-hidden="true">*</span>','Country {editing ? "(optional)" : <span aria-hidden="true">*</span>}').replace('Intended use <span aria-hidden="true">*</span>','Intended use {editing ? "(optional)" : <span aria-hidden="true">*</span>}')
p.write_text(s)
edit('apps/web/src/components/app/WorkspaceCreateForm.tsx','  onCreated,\n}: {','  onCreated,\n  initialSetup = false,\n}: {')
edit('apps/web/src/components/app/WorkspaceCreateForm.tsx','  kind: "personal" | "company";','  kind: "personal" | "company";\n  initialSetup?: boolean;')
edit('apps/web/src/components/app/WorkspaceCreateForm.tsx','          <details className="space-y-4">','          {!initialSetup && <details className="space-y-4">')
edit('apps/web/src/components/app/WorkspaceCreateForm.tsx','          </details>','          </details>}')
