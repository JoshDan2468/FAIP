import { Link, useNavigate } from "@tanstack/react-router";
import {
  BarChart3,
  CreditCard,
  FilePlus2,
  FileText,
  Gauge,
  GitCompare,
  History,
  LayoutDashboard,
  LogOut,
  Settings,
  Users,
  type LucideIcon,
} from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { signOut } from "@/lib/auth-client";
import type { FaipUser } from "@faip/contracts";
import { cn } from "@/lib/utils";

interface NavItem {
  label: string;
  to: string;
  icon: LucideIcon;
  exact?: boolean;
}

const NAV_GROUPS: { heading: string; items: NavItem[] }[] = [
  {
    heading: "Workspace",
    items: [
      { label: "Overview", to: "/app", icon: LayoutDashboard, exact: true },
      { label: "Pipeline Assets", to: "/app/assets", icon: Gauge },
      { label: "New Assessment", to: "/app/assessments/new", icon: FilePlus2 },
      { label: "History", to: "/app/history", icon: History },
      { label: "Comparison", to: "/app/comparison", icon: GitCompare },
    ],
  },
  {
    heading: "Insights",
    items: [
      { label: "Analytics", to: "/app/analytics", icon: BarChart3 },
      { label: "Reports", to: "/app/reports", icon: FileText },
    ],
  },
  {
    heading: "Administration",
    items: [
      { label: "Team", to: "/app/team", icon: Users },
      { label: "Subscription", to: "/app/subscription", icon: CreditCard },
      { label: "Settings", to: "/app/settings", icon: Settings },
    ],
  },
];

function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-4" aria-label="Workspace">
      {NAV_GROUPS.map((group) => (
        <div key={group.heading}>
          <p className="px-3 pb-2 font-mono text-[10px] uppercase tracking-[0.2em] text-primary-foreground/35">
            {group.heading}
          </p>
          <ul className="space-y-0.5">
            {group.items.map((item) => (
              <li key={item.to}>
                <Link
                  to={item.to}
                  onClick={onNavigate}
                  activeOptions={{ exact: item.exact ?? false }}
                  activeProps={{
                    className: "bg-teal/15 text-primary-foreground ring-1 ring-teal/30",
                  }}
                  className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-primary-foreground/65 transition-colors hover:bg-white/5 hover:text-primary-foreground data-[status=active]:text-primary-foreground"
                >
                  <item.icon className="h-4 w-4 shrink-0" strokeWidth={1.8} />
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function UserBlock({ user }: { user: FaipUser }) {
  const navigate = useNavigate();
  return (
    <div className="border-t border-white/10 p-3">
      <div className="rounded-lg bg-white/5 p-3">
        <p className="truncate text-sm font-medium text-primary-foreground">
          {user.workspaceName || `${user.firstName}'s Workspace`}
        </p>
        <p className="mt-0.5 truncate text-[11px] text-primary-foreground/50">
          {user.plan ? `${user.plan.plan} plan` : "No plan selected"} · {user.email}
        </p>
      </div>
      <button
        type="button"
        onClick={async () => {
          await signOut();
          void navigate({ to: "/login" });
        }}
        className="mt-2 flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-primary-foreground/65 transition-colors hover:bg-white/5 hover:text-primary-foreground"
      >
        <LogOut className="h-4 w-4" strokeWidth={1.8} />
        Sign out
      </button>
    </div>
  );
}

/** Desktop sidebar for the engineering workspace. */
export function AppSidebar({ user }: { user: FaipUser }) {
  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col bg-navy lg:flex">
      <div
        className="grid-texture pointer-events-none absolute inset-0 opacity-[0.05]"
        aria-hidden="true"
      />
      <div className="relative flex h-16 items-center border-b border-white/10 px-4">
        <Logo tone="light" size="sm" />
      </div>
      <div className="relative flex flex-1 flex-col overflow-hidden">
        <SidebarNav />
        <UserBlock user={user} />
      </div>
    </aside>
  );
}

/** Same navigation in a mobile drawer. */
export function AppSidebarDrawer({
  user,
  open,
  onClose,
}: {
  user: FaipUser;
  open: boolean;
  onClose: () => void;
}) {
  return (
    <div className={cn("fixed inset-0 z-50 lg:hidden", open ? "" : "pointer-events-none")}>
      <div
        className={cn(
          "absolute inset-0 bg-navy-deep/60 transition-opacity",
          open ? "opacity-100" : "opacity-0",
        )}
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        className={cn(
          "absolute inset-y-0 left-0 flex w-72 flex-col bg-navy transition-transform duration-200",
          open ? "translate-x-0" : "-translate-x-full",
        )}
        aria-hidden={!open}
      >
        <div className="flex h-16 items-center justify-between border-b border-white/10 px-4">
          <Logo tone="light" size="sm" />
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-primary-foreground/60 hover:text-primary-foreground"
            aria-label="Close menu"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
            >
              <path d="M18 6 6 18M6 6l12 12" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        <SidebarNav onNavigate={onClose} />
        <UserBlock user={user} />
      </aside>
    </div>
  );
}
