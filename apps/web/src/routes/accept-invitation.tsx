import { useCallback, useEffect, useRef, useState } from "react";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { Mail } from "lucide-react";
import { invitationAcceptanceSchema, projectSchema } from "@faip/contracts";
import { AuthShell } from "@/components/auth/AuthShell";
import { Button } from "@/components/ui/button";
import { getServerSession } from "@/lib/session";
import { workspaceRequest } from "@/lib/workspace-client";
import {
  acceptPendingInvitation,
  getPendingInvitation,
  preserveInvitation,
} from "@/lib/pending-invitation";

export const Route = createFileRoute("/accept-invitation")({
  beforeLoad: async () => ({ user: await getServerSession() }),
  validateSearch: (input: Record<string, unknown>) => ({
    organisationId: typeof input["organisationId"] === "string" ? input["organisationId"] : "",
  }),
  head: () => ({
    meta: [
      { title: "Accept Invitation — FAIP" },
      { name: "referrer", content: "no-referrer" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: AcceptInvitation,
});

function AcceptInvitation() {
  const { user } = Route.useRouteContext();
  const { organisationId: linkOrganisationId } = Route.useSearch();
  const router = useRouter();
  const [organisationId, setOrganisationId] = useState("");
  const [fallbackToken, setFallbackToken] = useState("");
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const initialized = useRef(false);
  const accepting = useRef(false);

  const load = useCallback(async () => {
    setReady(false);
    setError("");
    const token = new URLSearchParams(window.location.hash.slice(1)).get("token") ?? "";
    if (token) {
      const parsed = invitationAcceptanceSchema.safeParse({
        organisationId: linkOrganisationId,
        token,
      });
      if (!parsed.success) {
        setError(
          "This invitation link is invalid. Ask your organisation administrator for a new one.",
        );
        setReady(true);
        return;
      }
      try {
        await preserveInvitation(parsed.data.organisationId, parsed.data.token);
        window.history.replaceState(
          window.history.state,
          "",
          window.location.pathname + window.location.search,
        );
        setOrganisationId(parsed.data.organisationId);
        setFallbackToken("");
      } catch {
        // Keep the original fragment so a temporary connection failure does not lose the link.
        setFallbackToken(token);
        setOrganisationId(parsed.data.organisationId);
        setError("We could not save this invitation yet. Retry while the original link is open.");
      }
    } else {
      try {
        const pending = await getPendingInvitation();
        if (pending.pending) setOrganisationId(pending.organisationId);
        else
          setError(
            "This invitation is unavailable. Reopen the original email link or request a new invitation.",
          );
      } catch {
        setError("Unable to check your invitation. Try again.");
      }
    }
    setReady(true);
  }, [linkOrganisationId]);
  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;
    void load();
  }, [load]);

  async function accept() {
    if (!organisationId || fallbackToken || accepting.current) return;
    accepting.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await acceptPendingInvitation();
      router.options.context.queryClient.clear();
      await router.invalidate();
      if (user?.registration.required) {
        await router.navigate({ to: "/onboarding" });
        return;
      }
      const projectId = user?.registration.projectId;
      if (projectId) {
        try {
          await workspaceRequest(
            `/organisations/${result.organisationId}/projects/${projectId}`,
            projectSchema,
          );
          await router.navigate({
            to: "/app/workspaces/$organisationId/projects",
            params: { organisationId: result.organisationId },
            search: { id: projectId },
          });
          return;
        } catch {
          /* The project may have moved; membership still succeeded. */
        }
      }
      await router.navigate({
        to: "/app/workspaces/$organisationId",
        params: { organisationId: result.organisationId },
      });
    } catch {
      setError(
        "This invitation could not be accepted. Check that you are signed in with the invited email and that the invitation and team seat are still available.",
      );
    } finally {
      accepting.current = false;
      setBusy(false);
    }
  }

  return (
    <AuthShell>
      <Mail className="mb-4 size-6 text-primary" aria-hidden="true" />
      <div className="auth-form-heading">
        <h1>Join your team</h1>
        <p>Membership is granted only to the verified email address named in the invitation.</p>
      </div>
      {!ready && (
        <p role="status" className="mt-6 text-sm text-muted-foreground">
          Checking invitation…
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="mt-5 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
        >
          {error}
        </p>
      )}
      {ready && fallbackToken && (
        <Button type="button" variant="outline" className="mt-5" onClick={() => void load()}>
          Retry saving invitation
        </Button>
      )}
      {ready && organisationId && !fallbackToken && !user && (
        <div className="mt-6 space-y-3 text-sm leading-6 text-muted-foreground">
          <p>
            Your invitation is saved in this browser. Sign in or create an account with the invited
            email, then return here to accept it.
          </p>
          <div className="flex gap-4">
            <Link
              to="/login"
              className="font-medium text-primary underline-offset-2 hover:underline"
            >
              Sign in
            </Link>
            <Link
              to="/signup"
              className="font-medium text-primary underline-offset-2 hover:underline"
            >
              Create account
            </Link>
          </div>
        </div>
      )}
      {ready && organisationId && !fallbackToken && user && (
        <>
          <p className="mt-5 text-sm text-muted-foreground">
            Signed in as <strong className="break-all text-foreground">{user.email}</strong>.
          </p>
          <Button
            type="button"
            className="mt-5 w-full"
            disabled={busy}
            onClick={() => void accept()}
          >
            {busy ? "Joining…" : "Accept invitation"}
          </Button>
        </>
      )}
      {ready && !organisationId && (
        <Button type="button" variant="outline" className="mt-5" onClick={() => void load()}>
          Try again
        </Button>
      )}
    </AuthShell>
  );
}
