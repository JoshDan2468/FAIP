import { useState } from "react";
import {
  createFileRoute,
  Link,
  Outlet,
  redirect,
  useLocation,
  useRouter,
} from "@tanstack/react-router";
import {
  Activity,
  Building2,
  ChartNoAxesCombined,
  ChevronRight,
  CreditCard,
  FileClock,
  Gauge,
  Menu,
  Settings,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/button";
import { getServerSession } from "@/lib/session";
import { getServerAdminAccess, type AdminSection } from "@/lib/admin";
import { adminTitles } from "@/lib/admin-navigation";
import { signOut } from "@/lib/auth-client";

export const Route = createFileRoute("/admin")({
  beforeLoad: async () => {
    const user = await getServerSession();
    if (!user) throw redirect({ to: "/login" });
    const access = await getServerAdminAccess();
    if (!access.capabilities.includes("reporting.read"))
      throw new Error("Platform reporting permission required");
    return { user, access };
  },
  head: () => ({
    meta: [
      { title: "Platform Control Room: FAIP" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: AdminShell,
  pendingComponent: () => (
    <p role="status" className="p-8">
      Verifying platform access…
    </p>
  ),
  errorComponent: () => (
    <div className="flex min-h-svh items-center justify-center bg-surface-alt p-6">
      <section role="alert" className="max-w-lg rounded-lg border border-border bg-background p-8">
        <ShieldCheck className="mb-4 h-8 w-8 text-teal-strong" aria-hidden="true" />
        <h1 className="text-xl font-semibold">Platform access unavailable</h1>
        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          A current platform operator grant, a fresh sign in and MFA verification by the server
          within the last five minutes are required. Organisation administrator permissions do not
          provide platform access. The service may also be temporarily unavailable.
        </p>
        <div className="mt-6 flex flex-wrap gap-4">
          <Link to="/security" className="text-sm font-medium text-teal-strong">
            Set up or verify MFA
          </Link>
          <Link to="/login" className="text-sm font-medium text-teal-strong">
            Refresh your sign in
          </Link>
          <Link to="/app" className="text-sm text-muted-foreground">
            Return to workspaces
          </Link>
        </div>
      </section>
    </div>
  ),
});
const navigation = [
  { section: "overview", icon: Gauge },
  { section: "users", icon: Users },
  { section: "organisations", icon: Building2 },
  { section: "subscriptions", icon: CreditCard },
  { section: "usage", icon: ChartNoAxesCombined },
  { section: "model-operations", icon: Activity },
  { section: "audit", icon: FileClock },
  { section: "health", icon: ShieldCheck },
  { section: "settings", icon: Settings },
] as const;
function AdminShell() {
  const { user } = Route.useRouteContext(),
    router = useRouter();
  const [open, setOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const pathname = useLocation({ select: (location) => location.pathname });
  const segment = pathname.replace(/\/$/, "").split("/").at(-1);
  const section = segment && segment in adminTitles ? (segment as AdminSection) : "overview";
  return (
    <div className="min-h-svh bg-surface-alt lg:grid lg:grid-cols-[240px_minmax(0,1fr)]">
      <aside className="flex flex-col bg-navy text-white lg:sticky lg:top-0 lg:h-svh">
        <div className="flex items-center justify-between px-6 py-5 lg:py-7">
          <Link to="/admin" aria-label="FAIP control room">
            <Logo tone="light" size="sm" className="[&>span>span]:hidden" />
          </Link>
          <button
            type="button"
            className="rounded p-2 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white lg:hidden"
            aria-label={open ? "Close administration navigation" : "Open administration navigation"}
            aria-controls="admin-navigation"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
        <div
          className={`${open ? "flex" : "hidden"} flex-1 flex-col lg:flex`}
          id="admin-navigation"
        >
          <p className="px-6 pb-4 text-[10px] font-semibold uppercase tracking-[0.2em] text-white/55">
            Platform control room
          </p>
          <nav aria-label="Platform administration" className="space-y-1 px-3">
            {navigation.map(({ section: item, icon: Icon }) => {
              const className = `flex items-center gap-3 rounded-md px-3 py-2.5 text-sm transition-colors ${section === item ? "bg-teal/20 font-semibold text-white shadow-[inset_3px_0_0_var(--brand-teal)]" : "text-white/70 hover:bg-white/10 hover:text-white"}`;
              return item === "overview" ? (
                <Link
                  key={item}
                  to="/admin"
                  className={className}
                  aria-current={section === item ? "page" : undefined}
                  onClick={() => setOpen(false)}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {adminTitles[item]}
                </Link>
              ) : (
                <Link
                  key={item}
                  to="/admin/$section"
                  params={{ section: item }}
                  search={{
                    page: 1,
                    size: 25,
                    q: "",
                    status: "all",
                    sort: "createdAt",
                    direction: "desc",
                    verified: "all",
                    action: "",
                    scope: "all",
                    organisationId: "",
                  }}
                  className={className}
                  aria-current={section === item ? "page" : undefined}
                  onClick={() => setOpen(false)}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  {adminTitles[item]}
                </Link>
              );
            })}
          </nav>
          <div className="mx-6 mt-auto border-t border-white/15 py-6 text-xs leading-5 text-white/65">
            <p className="font-medium text-white">Reporting access only</p>
            <p className="mt-1">
              Administrative changes require MFA and additional approval controls.
            </p>
            <Link
              to="/app"
              className="mt-4 inline-flex items-center gap-2 text-white hover:underline"
            >
              Back to workspaces
              <ChevronRight className="h-3 w-3" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </aside>
      <div className="min-w-0">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border bg-background px-5 py-4 lg:px-8">
          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-2 text-xs text-muted-foreground"
          >
            <span>Platform</span>
            <ChevronRight className="h-3 w-3" aria-hidden="true" />
            <span className="font-medium text-foreground">{adminTitles[section]}</span>
          </nav>
          <div className="flex items-center gap-3">
            <span className="hidden text-xs text-teal-strong sm:inline">Read only session</span>
            <span className="max-w-40 truncate text-sm font-medium">{user.displayName}</span>
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={async () => {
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
                  setBusy(false);
                }
              }}
            >
              {busy ? "Signing out…" : "Sign out"}
            </Button>
          </div>
        </header>
        {error && (
          <p role="alert" className="px-5 pt-4 text-sm text-destructive">
            {error}
          </p>
        )}
        <main id="admin-content" className="mx-auto max-w-[1440px] px-5 py-7 lg:px-8 lg:py-9">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
