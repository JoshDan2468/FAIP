import { createFileRoute, Link, redirect, useRouter } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { getServerSession } from "@/lib/session";
import { getServerPlans } from "@/lib/billing";
import { SubscriptionPlans } from "@/components/app/SubscriptionPlans";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/plans")({
  beforeLoad: async () => {
    if (!(await getServerSession())) throw redirect({ to: "/login" });
  },
  loader: () => getServerPlans(),
  staleTime: 0,
  gcTime: 0,
  head: () => ({
    meta: [{ title: "Plans: FAIP" }, { name: "robots", content: "noindex, nofollow" }],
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
    <div className="min-h-svh bg-[#071b2a] text-white">
      <header className="flex h-14 items-center border-b border-white/10 px-4 sm:px-6">
        <Button asChild variant="ghost" size="icon" className="text-white hover:bg-white/10">
          <Link to="/app" aria-label="Back to workspaces">
            <ArrowLeft aria-hidden="true" />
          </Link>
        </Button>
      </header>
      <main className="mx-auto max-w-[1440px] px-5 pb-12 pt-12 sm:px-8 sm:pt-16 lg:px-12">
        <SubscriptionPlans plans={plans} />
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
