import { useEffect, useState } from "react";
import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { workspaceListSchema } from "@faip/contracts";
import { getServerOrganisations } from "@/lib/workspaces";
import { workspaceRequest } from "@/lib/workspace-client";
import { Button } from "@/components/ui/button";
import { EngineeringPageMain } from "@/components/app/Engineering";
import { preferredWorkspace } from "@/lib/workspace-preference";
import { useRouter } from "@tanstack/react-router";
export const Route = createFileRoute("/app/")({
  validateSearch: (input: Record<string, unknown>): { choose?: boolean } =>
    input["choose"] === true || input["choose"] === "true" ? { choose: true } : {},
  loaderDeps: ({ search }) => ({ choose: search.choose }),
  loader: async ({ deps }) => {
    const workspaces = await getServerOrganisations();
    if (workspaces.items.length === 0) throw redirect({ to: "/onboarding" });
    if (workspaces.items.length === 1 && !workspaces.nextCursor && !deps.choose)
      throw redirect({
        to: "/app/workspaces/$organisationId",
        params: { organisationId: workspaces.items[0]!.id },
      });
    return workspaces;
  },
  component: Workspaces,
});
function Workspaces() {
  const initial = Route.useLoaderData();
  const { user } = Route.useRouteContext();
  const { choose } = Route.useSearch();
  const router = useRouter();
  const [resolving, setResolving] = useState(!choose);
  useEffect(() => {
    if (choose) {
      setResolving(false);
      return;
    }
    const id = preferredWorkspace(
      user.id,
      initial.items.map((item) => item.id),
    );
    if (!id) {
      setResolving(false);
      return;
    }
    void router
      .navigate({ to: "/app/workspaces/$organisationId", params: { organisationId: id } })
      .catch(() => setResolving(false));
  }, [choose, user.id, initial, router]);
  const [page, setPage] = useState<{ items: typeof initial.items; nextCursor: string | null }>(
      initial,
    ),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    setPage(initial);
  }, [initial]);
  if (resolving)
    return (
      <EngineeringPageMain>
        <p role="status">Checking your saved workspace...</p>
      </EngineeringPageMain>
    );
  return (
    <EngineeringPageMain>
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Your workspaces</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Choose a workspace or create one for your engineering work.
          </p>
        </div>
        <Button asChild>
          <Link to="/app/organisations/new">Create company workspace</Link>
        </Button>
      </div>
      {error && (
        <p role="alert" className="mb-4 text-destructive">
          {error}
        </p>
      )}
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {page.items.map((org) => (
          <li key={org.id}>
            <Link
              to="/app/workspaces/$organisationId"
              params={{ organisationId: org.id }}
              className="block h-full rounded-xl border border-border bg-background p-6 transition-colors hover:border-teal"
            >
              <h2 className="font-semibold">{org.name}</h2>
              <p className="mt-2 text-sm capitalize text-muted-foreground">
                {org.role === "admin" ? "Administrator" : org.role}
              </p>
              <p className="mt-3 text-xs font-medium text-foreground">
                {org.workspaceKind === "personal"
                  ? "Personal workspace"
                  : org.workspaceKind === "company"
                    ? "Company workspace"
                    : "Existing workspace"}
              </p>
              {org.workspaceKind === "company" && (
                <p className="mt-1 text-xs text-muted-foreground">
                  {org.verificationStatus === "verified"
                    ? "Company verified"
                    : "Company verification not completed"}
                </p>
              )}
              <p className="mt-2 text-xs text-muted-foreground">
                {[org.industry, org.country].filter(Boolean).join(" · ") || "Workspace"}
              </p>
            </Link>
          </li>
        ))}
      </ul>
      {page.nextCursor && (
        <Button
          variant="outline"
          className="mt-6"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setError("");
            try {
              const next = await workspaceRequest(
                `/me/organisations?limit=50&after=${page.nextCursor}`,
                workspaceListSchema,
              );
              setPage({ items: [...page.items, ...next.items], nextCursor: next.nextCursor });
            } catch (error) {
              setError(error instanceof Error ? error.message : "Unable to load workspaces.");
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? "Loading…" : "Load more workspaces"}
        </Button>
      )}
    </EngineeringPageMain>
  );
}
