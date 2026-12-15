import { createFileRoute, Link, redirect, useRouter } from "@tanstack/react-router";
import { getServerSession } from "@/lib/session";
import { getServerPlans } from "@/lib/billing";
import { SubscriptionPlans } from "@/components/app/SubscriptionPlans";
import { LogoLink } from "@/components/brand/Logo";

export const Route = createFileRoute("/plans")({
  beforeLoad: async () => {
    if (!(await getServerSession())) throw redirect({ to: "/login" });
  },
  loader: () => getServerPlans(),
  staleTime: 0,
  gcTime: 0,
  head: () => ({
    meta: [{ title: "Plans — FAIP" }, { name: "robots", content: "noindex, nofollow" }],
  }),
  pendingComponent: () => (
    <p role="status" className="p-8">
      Loading available plans…
    </p>
  ),
  errorComponent: PlansError,
  component: PlansScreen,
});
function PlansScreen() {
  const { plans } = Route.useLoaderData();
  return (
    <div className="min-h-svh bg-surface-alt">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border bg-background px-5 py-5 sm:px-8">
        <LogoLink size="sm" />
        <Link to="/app" className="text-sm font-medium text-teal-strong">
          Your workspaces
        </Link>
      </header>
      <main className="mx-auto max-w-5xl px-5 py-10 sm:px-8">
        <SubscriptionPlans plans={plans} />
        <p className="mt-8 text-sm leading-6 text-muted-foreground">
          To configure a plan, open a workspace and choose <strong>Plan & seats</strong>.
          Organisation owners manage the configuration.
        </p>
      </main>
    </div>
  );
}
function PlansError() {
  const router = useRouter();
  return (
    <main className="mx-auto max-w-xl p-8">
      <h1 className="text-xl font-semibold">Plans unavailable</h1>
      <p role="alert" className="mt-3 text-sm text-muted-foreground">
        Your session may have expired or the subscription service is unavailable.
      </p>
      <button
        className="mt-4 text-sm font-medium text-teal-strong"
        onClick={() => void router.invalidate()}
      >
        Try again
      </button>
    </main>
  );
}
