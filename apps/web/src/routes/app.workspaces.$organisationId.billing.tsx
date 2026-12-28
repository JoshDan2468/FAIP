import { createFileRoute, useRouter } from "@tanstack/react-router";
import { currentSubscriptionSchema } from "@faip/contracts";
import { getServerBillingPage } from "@/lib/billing";
import { getEngineeringOverview } from "@/lib/engineering-overview";
import { workspaceRequest } from "@/lib/workspace-client";
import { PlanUsagePage } from "@/components/app/PlanUsagePage";
import { Route as WorkspaceRoute } from "./app.workspaces.$organisationId";

export const Route = createFileRoute("/app/workspaces/$organisationId/billing")({
  loader: async ({ params }) => {
    const input = { data: { organisationId: params.organisationId } };
    const [billing, engineering] = await Promise.all([
      getServerBillingPage(input),
      getEngineeringOverview(input).catch(() => null),
    ]);
    return { ...billing, engineering };
  },
  staleTime: 0,
  gcTime: 0,
  pendingComponent: () => (
    <p role="status" className="py-8">
      Reading plan and usage information…
    </p>
  ),
  errorComponent: BillingError,
  component: BillingScreen,
});

function BillingScreen() {
  const data = Route.useLoaderData();
  const { organisationId } = Route.useParams();
  const { workspace } = WorkspaceRoute.useLoaderData();
  const router = useRouter();
  const refresh = async () => {
    router.options.context.queryClient.clear();
    await router.invalidate();
  };

  return (
    <PlanUsagePage
      organisationId={organisationId}
      personal={workspace.organisation.workspaceKind === "personal"}
      current={data.current}
      currentDetails={data.currentDetails}
      plans={data.plans}
      entitlements={data.entitlements.decisions}
      engineering={data.engineering}
      onConfigure={async (input) => {
        await workspaceRequest(
          `/organisations/${organisationId}/subscription/configure`,
          currentSubscriptionSchema,
          "POST",
          input,
        );
        await refresh();
      }}
      onCancel={async (expectedVersion) => {
        await workspaceRequest(
          `/organisations/${organisationId}/subscription/cancel`,
          currentSubscriptionSchema,
          "POST",
          { expectedVersion },
        );
        await refresh();
      }}
    />
  );
}

function BillingError() {
  const router = useRouter();
  return (
    <div role="alert" className="rounded-lg border border-border bg-background p-6">
      <h2 className="font-semibold">Subscription information unavailable</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        Your workspace access may have changed, or the service may be unavailable.
      </p>
      <button
        className="mt-4 text-sm font-medium text-teal-strong"
        onClick={() => void router.invalidate()}
      >
        Try again
      </button>
    </div>
  );
}
