import { EngineeringDraftProvider } from "@/components/app/EngineeringDraft";
import { useRef, useState } from "react";
import {
  createFileRoute,
  Link,
  Outlet,
  redirect,
  useRouter,
  useRouterState,
} from "@tanstack/react-router";
import { ChevronDown, LogOut, Monitor, Moon, Settings, Sun, UserRound } from "lucide-react";
import {
  ActionMenu,
  ActionMenuContent,
  ActionMenuItem,
  ActionMenuLabel,
  ActionMenuRadioGroup,
  ActionMenuRadioItem,
  ActionMenuSeparator,
  ActionMenuTrigger,
} from "@/components/ui/action-menu";
import { useAppearance, type AppearancePreference } from "@/components/ui/appearance-provider";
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
  head: () => ({ meta: [{ title: "Engineering workspace: FAIP" }] }),
  component: AppShell,
  pendingComponent: () => (
    <main role="status" className="p-8">
      Loading your workspace…
    </main>
  ),
});
function AppShell() {
  const { user } = Route.useRouteContext();
  const profileName = user.displayName.trim() || "FAIP user";
  const profileInitials =
    profileName
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0))
      .join("")
      .toUpperCase() || "F";
  const accountKind =
    user.registration.onboardingKind === "individual" ? "Individual" : "Corporate";
  const router = useRouter();
  const appearance = useAppearance();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const organisationId = pathname.match(/\/app\/workspaces\/([^/]+)/)?.[1];
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pageLabel = pathname.includes("/projects")
    ? "Projects"
    : pathname.includes("/assessments")
      ? "Predictions"
      : pathname.includes("/assets")
        ? "Pipeline assets"
        : pathname.includes("/reports")
          ? "Reports"
          : pathname.includes("/billing")
            ? "Plan & Usage"
            : pathname.includes("/team")
              ? "Team management"
              : pathname.includes("/settings") || pathname.includes("/security")
                ? "Settings"
                : pathname.includes("/profile")
                  ? "Settings"
                  : pathname.includes("/help")
                    ? "Help & Support"
                    : "Dashboard";
  return (
    <div className="engineering-shell">
      <header className="engineering-topbar">
        <div className="engineering-breadcrumb" aria-label="Breadcrumb">
          <Link to="/app" search={{ choose: true }}>
            Workspace
          </Link>
          <span aria-hidden="true">/</span>
          <strong aria-current="page">{pageLabel}</strong>
        </div>
        <div className="engineering-topbar-actions">
          <span className="engineering-preview-badge">Design preview</span>
          <details className="engineering-notification-menu">
            <summary aria-label="Notifications" title="Notifications">
              <img
                src="/icons/fluent-emoji-3d/notifications-bell.png"
                alt=""
                aria-hidden="true"
                width={28}
                height={28}
              />
            </summary>
            <div>
              <h2>Notifications</h2>
              <p>No notification feed is configured for this workspace.</p>
            </div>
          </details>
          <ActionMenu>
            <ActionMenuTrigger asChild>
              <button
                type="button"
                className="engineering-account-trigger"
                aria-label={`${profileName} profile menu`}
              >
                <span className="engineering-avatar">{profileInitials}</span>
                <span className="engineering-user-meta">
                  <strong>{profileName}</strong>
                  <small>{accountKind}</small>
                </span>
                <ChevronDown size={14} aria-hidden="true" />
              </button>
            </ActionMenuTrigger>
            <ActionMenuContent align="end" sideOffset={10} className="engineering-account-menu">
              <div className="engineering-account-card">
                <span className="engineering-avatar">{profileInitials}</span>
                <span className="engineering-user-meta">
                  <strong>{profileName}</strong>
                  <small>{accountKind}</small>
                  <small className="engineering-account-email">{user.email}</small>
                </span>
              </div>
              <ActionMenuSeparator />
              {organisationId && (
                <Link
                  to="/app/workspaces/$organisationId/billing"
                  params={{ organisationId }}
                  className="engineering-account-plan"
                >
                  <img src="/icons/fluent-emoji-3d/credit-card.png" alt="" aria-hidden="true" />
                  <span>
                    <strong>Plan &amp; usage</strong>
                    <small>Review current workspace access</small>
                  </span>
                </Link>
              )}
              <ActionMenuItem asChild className="engineering-account-item">
                <Link to="/app/profile">
                  <UserRound aria-hidden="true" /> My profile
                </Link>
              </ActionMenuItem>
              {organisationId && (
                <ActionMenuItem asChild className="engineering-account-item">
                  <Link to="/app/workspaces/$organisationId/settings" params={{ organisationId }}>
                    <Settings aria-hidden="true" /> Workspace settings
                  </Link>
                </ActionMenuItem>
              )}
              <ActionMenuItem asChild className="engineering-account-item">
                <Link to="/security">
                  <Settings aria-hidden="true" /> Account security
                </Link>
              </ActionMenuItem>
              <ActionMenuSeparator />
              <ActionMenuLabel className="engineering-appearance-label">Appearance</ActionMenuLabel>
              <ActionMenuRadioGroup
                value={appearance.preference}
                onValueChange={(value) => appearance.setPreference(value as AppearancePreference)}
              >
                <ActionMenuRadioItem value="light" className="engineering-account-item">
                  <Sun aria-hidden="true" /> Light
                </ActionMenuRadioItem>
                <ActionMenuRadioItem value="dark" className="engineering-account-item">
                  <Moon aria-hidden="true" /> Dark
                </ActionMenuRadioItem>
                <ActionMenuRadioItem value="system" className="engineering-account-item">
                  <Monitor aria-hidden="true" /> System
                </ActionMenuRadioItem>
              </ActionMenuRadioGroup>
              <ActionMenuSeparator />
              <ActionMenuItem
                className="engineering-account-item is-signout"
                disabled={busy}
                onSelect={async (event) => {
                  event.preventDefault();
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
                <LogOut aria-hidden="true" /> {busy ? "Signing out…" : "Sign out"}
              </ActionMenuItem>
            </ActionMenuContent>
          </ActionMenu>
        </div>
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
      <footer className="engineering-app-footer">
        <span>FAIP · Flow Assurance Intelligence Platform</span>
      </footer>
    </div>
  );
}
