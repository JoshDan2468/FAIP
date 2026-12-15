import { createFileRoute, Link, redirect, useRouter } from "@tanstack/react-router";
import { LogoLink } from "@/components/brand/Logo";
import { getServerSession } from "@/lib/session";
import { getServerMfaStatus } from "@/lib/mfa";
import { MfaSettings } from "@/components/auth/MfaSettings";

export const Route = createFileRoute("/security")({
  beforeLoad: async () => {
    if (!(await getServerSession())) throw redirect({ to: "/login" });
  },
  loader: () => getServerMfaStatus(),
  staleTime: 0,
  gcTime: 0,
  head: () => ({
    meta: [
      { title: "Account security — FAIP" },
      { name: "robots", content: "noindex, nofollow" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  pendingComponent: () => (
    <p role="status" className="p-8">
      Reading account security…
    </p>
  ),
  errorComponent: SecurityError,
  component: SecurityScreen,
});
function SecurityScreen() {
  const status = Route.useLoaderData(),
    router = useRouter();
  return (
    <div className="min-h-svh bg-surface-alt">
      <header className="border-b border-border bg-background px-5 py-5 sm:px-8">
        <LogoLink size="sm" />
      </header>
      <main className="mx-auto max-w-4xl px-5 py-10 sm:px-8">
        <MfaSettings
          status={status}
          refresh={async () => {
            router.options.context.queryClient.clear();
            await router.invalidate();
          }}
          signedOut={async () => {
            router.options.context.queryClient.clear();
            await router.invalidate();
            await router.navigate({ to: "/login" });
          }}
        />
      </main>
    </div>
  );
}
function SecurityError() {
  const router = useRouter();
  return (
    <main className="mx-auto max-w-xl p-8">
      <h1 className="text-xl font-semibold">Account security unavailable</h1>
      <p role="alert" className="mt-3 text-sm text-muted-foreground">
        Your session may have expired or the service is unavailable. Sign in again or retry.
      </p>
      <div className="mt-5 flex gap-5">
        <button
          className="text-sm font-medium text-teal-strong"
          onClick={() => void router.invalidate()}
        >
          Retry
        </button>
        <Link className="text-sm text-teal-strong" to="/login">
          Sign in
        </Link>
      </div>
    </main>
  );
}
