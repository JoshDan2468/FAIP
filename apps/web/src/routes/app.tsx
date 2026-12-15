import { EngineeringDraftProvider } from "@/components/app/EngineeringDraft";
import { useRef, useState } from "react";
import { createFileRoute, Link, Outlet, redirect, useRouter } from "@tanstack/react-router";
import { ChevronDown, LogOut, Settings, UserRound } from "lucide-react";
import { LogoLink } from "@/components/brand/Logo";
import { Button } from "@/components/ui/button";
import { getServerSession } from "@/lib/session";
import { signOut } from "@/lib/auth-client";
import "@/components/app/engineering-shell.css";

export const Route = createFileRoute("/app")({
  beforeLoad: async () => {
    const user = await getServerSession();
    if (!user) throw redirect({ to: "/login" });
    if (user.registration.required) throw redirect({ to: "/onboarding" });
    return { user };
  },
  head: () => ({ meta: [{ title: "Engineering workspace — FAIP" }] }),
  component: AppShell,
  pendingComponent: () => (
    <main role="status" className="p-8">
      Loading your workspace…
    </main>
  ),
});
function AppShell() {
  const { user } = Route.useRouteContext();
  const router = useRouter();
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <div className="engineering-shell">
      <header className="engineering-topbar">
        <LogoLink size="sm" showSubtitle={false} />
        <span className="engineering-product-name">Flow Assurance Intelligence Platform</span>
        <details className="engineering-user-menu">
          <summary>
            <span className="engineering-avatar">{user.displayName.slice(0, 1)}</span>
            <span className="hidden sm:inline">{user.displayName}</span>
            <ChevronDown size={14} />
          </summary>
          <div>
            <Link to="/app/profile">
              <UserRound size={16} /> My profile
            </Link>
            <Link to="/security">
              <Settings size={16} /> Account security
            </Link>
            <Button
              variant="ghost"
              disabled={busy}
              onClick={async () => {
                if (pending.current) return;
                pending.current = true;
                setBusy(true);
                setError("");
                try {
                  await signOut();
                  router.options.context.queryClient.clear();
                  await router.invalidate();
                  await router.navigate({ to: "/login" });
                } catch {
                  setError("Unable to sign out. Please try again.");
                } finally {
                  pending.current = false;
                  setBusy(false);
                }
              }}
            >
              <LogOut size={16} />
              {busy ? "Signing out…" : "Sign out"}
            </Button>
          </div>
        </details>
      </header>
      {error && (
        <p role="alert" className="p-4 text-destructive">
          {error}
        </p>
      )}
      <div className="engineering-app-outlet">
        <EngineeringDraftProvider userId={user.id}>
          <Outlet />
        </EngineeringDraftProvider>
      </div>
    </div>
  );
}
