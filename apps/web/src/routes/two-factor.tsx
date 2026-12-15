import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { ShieldCheck } from "lucide-react";
import { AuthShell } from "@/components/auth/AuthShell";
import { MfaChallenge } from "@/components/auth/MfaChallenge";
import { getPendingInvitation } from "@/lib/pending-invitation";

export const Route = createFileRoute("/two-factor")({
  head: () => ({
    meta: [
      { title: "Verify second factor — FAIP" },
      { name: "robots", content: "noindex, nofollow" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: TwoFactorScreen,
});
function TwoFactorScreen() {
  const router = useRouter();
  return (
    <AuthShell>
      <ShieldCheck className="mb-5 h-8 w-8 text-teal-strong" aria-hidden="true" />
      <h1 className="text-2xl font-semibold">Verify your second factor</h1>
      <p className="mt-3 text-sm leading-6 text-muted-foreground">
        Complete your sign-in or refresh a sensitive session. A challenge alone does not grant
        access.
      </p>
      <MfaChallenge
        onSuccess={async () => {
          router.options.context.queryClient.clear();
          await router.invalidate();
          const pending = await getPendingInvitation().catch(() => ({ pending: false as const }));
          if (pending.pending)
            await router.navigate({ to: "/accept-invitation", search: { organisationId: "" } });
          else await router.navigate({ to: "/app" });
        }}
      />
      <p className="mt-6 text-xs leading-5 text-muted-foreground">
        If your sign-in challenge expired,{" "}
        <Link to="/login" className="font-medium text-teal-strong">
          sign in again
        </Link>
        . If both your authenticator and recovery codes are unavailable, contact your authorised
        platform support process; email recovery alone cannot remove MFA.
      </p>
    </AuthShell>
  );
}
