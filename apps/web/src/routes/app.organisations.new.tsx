import { createFileRoute, useRouter } from "@tanstack/react-router";
import { WorkspaceCreateForm } from "@/components/app/WorkspaceCreateForm";
import { EngineeringPageMain } from "@/components/app/Engineering";

export const Route = createFileRoute("/app/organisations/new")({ component: NewOrganisation });

function NewOrganisation() {
  const router = useRouter();
  return (
    <EngineeringPageMain>
      <section className="mx-auto max-w-2xl rounded-xl border border-border bg-background p-5 shadow-sm sm:p-8">
        <p className="text-xs font-semibold tracking-widest text-primary uppercase">
          Workspace setup
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">Create a company workspace</h1>
        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          You become the initial owner. Invite colleagues after the workspace is created.
        </p>
        <WorkspaceCreateForm
          kind="company"
          onCreated={async (organisationId) => {
            router.options.context.queryClient.clear();
            await router.invalidate();
            await router.navigate({
              to: "/app/workspaces/$organisationId",
              params: { organisationId },
            });
          }}
        />
      </section>
    </EngineeringPageMain>
  );
}
