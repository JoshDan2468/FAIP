import { useEffect, useRef, useState } from "react";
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
  head: () => ({
    meta: [{ title: "Account setup - FAIP" }, { name: "robots", content: "noindex, nofollow" }],
  }),
  component: Onboarding,
});
const setupSchema = z.object({
  accountType: z.enum(["individual", "company", "invitation"]),
  pendingInvitation: z.boolean(),
  workspaceId: z.string().uuid().nullable(),
});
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
    void workspaceRequest("/invitations/setup", setupSchema, "POST", {})
      .then(async (setup) => {
        if (!active) return;
        router.options.context.queryClient.clear();
        await router.invalidate();
        if (!active) return;
        if (setup.pendingInvitation) {
          await router.navigate({ to: "/accept-invitation", search: { organisationId: "" } });
        } else if (setup.workspaceId) {
          await router.navigate({
            to: "/app/workspaces/$organisationId",
            params: { organisationId: setup.workspaceId },
          });
        } else {
          // Actual memberships, including invited memberships, outrank registration intent.
          const { getServerOrganisations } = await import("@/lib/workspaces");
          const workspaces = await getServerOrganisations();
          if (!active) return;
          if (workspaces.items.length) await router.navigate({ to: "/app" });
          else setState(setup.accountType === "invitation" ? "invitation" : "company");
        }
      })
      .catch((cause: unknown) => {
        if (active) {
          setError(cause instanceof Error ? cause.message : "Unable to finish account setup.");
          setState("error");
        }
      });
    return () => {
      active = false;
    };
  }, [router, retry]);
  return (
    <AuthShell
      wide
      footer={
        <Button
          variant="ghost"
          disabled={signingOut}
          onClick={async () => {
            if (logoutPending.current) return;
            logoutPending.current = true;
            setSigningOut(true);
            setError("");
            try {
              await signOut();
              router.options.context.queryClient.clear();
              await router.invalidate();
              await router.navigate({ to: "/login" });
            } catch {
              setError("Unable to sign out. Please try again.");
            } finally {
              logoutPending.current = false;
              setSigningOut(false);
            }
          }}
        >
          {signingOut ? "Signing out..." : "Sign out"}
        </Button>
      }
    >
      <div className="auth-form-heading">
        <h1>
          {state === "company"
            ? "Set up your company workspace"
            : state === "invitation"
              ? "Join your company"
              : "Preparing your workspace"}
        </h1>
        <p>
          {state === "company"
            ? "Add the required company details. Professional profile information can be added later."
            : state === "invitation"
              ? "Reopen the invitation sent to your verified email. No unrelated workspace will be created."
              : "We are securely checking your account and existing workspaces."}
        </p>
      </div>
      {error && (
        <p role="alert" className="mt-5 text-destructive">
          {error}
        </p>
      )}
      {state === "loading" && (
        <p role="status" className="mt-5">
          Opening your workspace...
        </p>
      )}
      {state === "error" && (
        <Button className="mt-5" onClick={() => setRetry((value) => value + 1)}>
          Try again
        </Button>
      )}
      {state === "company" && (
        <WorkspaceCreateForm
          kind="company"
          initialSetup
          onCreated={async (organisationId) => {
            router.options.context.queryClient.clear();
            await router.invalidate();
            await router.navigate({
              to: "/app/workspaces/$organisationId",
              params: { organisationId },
            });
          }}
        />
      )}
      {state === "invitation" && (
        <p className="mt-5">
          <Link to="/accept-invitation" search={{ organisationId: "" }} className="underline">
            Check saved invitation
          </Link>
        </p>
      )}
    </AuthShell>
  );
}
