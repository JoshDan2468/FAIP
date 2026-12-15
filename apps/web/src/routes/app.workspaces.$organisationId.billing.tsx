import { createFileRoute, useRouter } from "@tanstack/react-router";
import {
  currentSubscriptionSchema,
  sandboxCommandResponseSchema,
  sandboxPreviewSchema,
  sandboxRecoveryResponseSchema,
} from "@faip/contracts";
import { getServerBilling, getServerSandboxBilling } from "@/lib/billing";
import { workspaceRequest } from "@/lib/workspace-client";
import { OrganisationBilling } from "@/components/app/OrganisationBilling";
import { SandboxBilling } from "@/components/app/SandboxBilling";

export const Route = createFileRoute("/app/workspaces/$organisationId/billing")({
  loader: async ({ params }) => {
    const input = { data: { organisationId: params.organisationId } };
    const [foundation, sandbox] = await Promise.all([
      getServerBilling(input),
      getServerSandboxBilling(input),
    ]);
    return { ...foundation, sandbox };
  },
  staleTime: 0,
  gcTime: 0,
  pendingComponent: () => (
    <p role="status" className="py-8">
      Reading plan and seat usage…
    </p>
  ),
  errorComponent: BillingError,
  component: BillingScreen,
});
function BillingScreen() {
  const data = Route.useLoaderData(),
    { organisationId } = Route.useParams(),
    router = useRouter();
  const refresh = async () => {
    router.options.context.queryClient.clear();
    await router.invalidate();
  };
  return (
    <>
      <OrganisationBilling
        key={`${organisationId}:${data.current.subscription?.version ?? 0}`}
        {...data}
        sandboxAvailable={data.sandbox.enabled}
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
      <SandboxBilling
        key={organisationId}
        data={data.sandbox}
        onRefresh={refresh}
        onPreview={(input) =>
          workspaceRequest(
            `/organisations/${organisationId}/billing/preview`,
            sandboxPreviewSchema,
            "POST",
            input,
          )
        }
        onRecovery={(input) =>
          workspaceRequest(
            `/organisations/${organisationId}/billing/recovery`,
            sandboxRecoveryResponseSchema,
            "POST",
            input,
          )
        }
        onCheckout={(input) =>
          workspaceRequest(
            `/organisations/${organisationId}/billing/checkout`,
            sandboxCommandResponseSchema,
            "POST",
            input,
          )
        }
        onSeats={(input) =>
          workspaceRequest(
            `/organisations/${organisationId}/billing/seats`,
            sandboxCommandResponseSchema,
            "POST",
            input,
          )
        }
        onCancel={(input) =>
          workspaceRequest(
            `/organisations/${organisationId}/billing/cancel`,
            sandboxCommandResponseSchema,
            "POST",
            input,
          )
        }
      />
    </>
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
