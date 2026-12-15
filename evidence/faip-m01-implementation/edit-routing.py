from pathlib import Path
r=Path.cwd()
def edit(f,a,b):
 p=r/f;s=p.read_text();assert a in s,(f,a[:70]);p.write_text(s.replace(a,b))
(r/'apps/web/src/lib/workspace-preference.ts').write_text('''// A user-scoped convenience hint, never authorization or identity state.
const key = (userId: string) => `faip:last-workspace:${userId}`;
export function preferredWorkspace(userId: string, authorisedIds: readonly string[]): string | null {
  try {
    const value = localStorage.getItem(key(userId));
    if (value && authorisedIds.includes(value)) return value;
    if (value) localStorage.removeItem(key(userId));
  } catch { /* Storage can be disabled. Use the chooser. */ }
  return null;
}
export function rememberWorkspace(userId: string, workspaceId: string) {
  try { localStorage.setItem(key(userId), workspaceId); } catch { /* Optional hint only. */ }
}
''')
edit('apps/web/src/routes/app.index.tsx','import { EngineeringPageMain } from "@/components/app/Engineering";','import { EngineeringPageMain } from "@/components/app/Engineering";\nimport { preferredWorkspace } from "@/lib/workspace-preference";\nimport { useRouter } from "@tanstack/react-router";')
edit('apps/web/src/routes/app.index.tsx','  loader: async () => {','  validateSearch: (input: Record<string, unknown>) => ({ choose: input["choose"] === true || input["choose"] === "true" }),\n  loaderDeps: ({ search }) => ({ choose: search.choose }),\n  loader: async ({ deps }) => {')
edit('apps/web/src/routes/app.index.tsx','    return workspaces;','''    if (workspaces.items.length === 1 && !workspaces.nextCursor && !deps.choose)
      throw redirect({ to: "/app/workspaces/$organisationId", params: { organisationId: workspaces.items[0].id } });
    return workspaces;''')
edit('apps/web/src/routes/app.index.tsx','  const initial = Route.useLoaderData();','''  const initial = Route.useLoaderData();
  const { user } = Route.useRouteContext();
  const { choose } = Route.useSearch();
  const router = useRouter();
  const [resolving, setResolving] = useState(!choose);
  useEffect(() => {
    if (choose) { setResolving(false); return; }
    const id = preferredWorkspace(user.id, initial.items.map((item) => item.id));
    if (!id) { setResolving(false); return; }
    void router.navigate({ to: "/app/workspaces/$organisationId", params: { organisationId: id } })
      .catch(() => setResolving(false));
  }, [choose, user.id, initial, router]);''')
edit('apps/web/src/routes/app.index.tsx','  return (\n    <EngineeringPageMain>','  if (resolving) return <EngineeringPageMain><p role="status">Checking your saved workspace…</p></EngineeringPageMain>;\n  return (\n    <EngineeringPageMain>')
edit('apps/web/src/routes/app.workspaces.$organisationId.tsx','import { createFileRoute,','import { useEffect } from "react";\nimport { rememberWorkspace } from "@/lib/workspace-preference";\nimport { Route as AppRoute } from "./app";\nimport { createFileRoute,')
edit('apps/web/src/routes/app.workspaces.$organisationId.tsx','  const org = workspace.organisation;','''  const org = workspace.organisation;
  const { user } = AppRoute.useRouteContext();
  useEffect(() => { rememberWorkspace(user.id, org.id); }, [user.id, org.id]);''')
edit('apps/web/src/routes/app.workspaces.$organisationId.tsx','to="/app" className="engineering-breadcrumb"','to="/app" search={{ choose: true }} className="engineering-breadcrumb"')
edit('apps/web/src/routes/app.workspaces.$organisationId.tsx','            </select>','''            </select>
            <Link to="/app" search={{ choose: true }} className="mt-2 inline-block text-xs underline">All workspaces</Link>''')
# Profile enrichment is not minimum account setup.
edit('packages/contracts/src/schemas/foundation.ts','        required: z.boolean(),','        required: z.boolean(),\n        profileComplete: z.boolean().optional(),')
edit('apps/api/src/modules/users/repository.ts','      onboardingRequired: users.onboardingRequired,','      onboardingRequired: users.onboardingRequired,\n      profileCompletedAt: users.profileCompletedAt,')
edit('apps/api/src/modules/organisations/routes.ts','          required: user.onboardingRequired,','          required: user.onboardingRequired,\n          profileComplete: user.profileCompletedAt !== null,')
edit('apps/web/src/routes/app.workspaces.$organisationId.index.tsx','profileComplete={!user.registration.required}','profileComplete={user.registration.profileComplete ?? !user.registration.required}')
# Profile must always retain a valid full name.
p=r/'apps/web/src/components/auth/ProfessionalProfileForm.tsx';s=p.read_text();start=s.index('id="profile-full-name"');end=s.index('/>',start);piece=s[start:end].replace('required={!editing}','required');p.write_text(s[:start]+piece+s[end:])
