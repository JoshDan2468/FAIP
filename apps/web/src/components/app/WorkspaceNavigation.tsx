import { useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  Box,
  ChartNoAxesCombined,
  ChevronLeft,
  FileDown,
  FolderOpen,
  Gauge,
  Layers3,
  Menu,
  Plus,
  Settings,
  UserRound,
  UsersRound,
  WalletCards,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

type Props = { organisationId: string; personal: boolean; permissions: readonly string[] };
export function WorkspaceNavigation({ organisationId, personal, permissions }: Props) {
  const [collapsed, setCollapsed] = useState(false);
  const [open, setOpen] = useState(false);
  const root = "/app/workspaces/$organisationId" as const;
  const groups: {
    title: string;
    items: {
      name: string;
      icon: LucideIcon;
      path?: string;
      soon?: boolean;
      permission?: string;
    }[];
  }[] = [
    {
      title: "Workspace",
      items: [
        { name: "Overview", icon: Gauge, path: root },
        {
          name: "Projects",
          icon: FolderOpen,
          path: root + "/projects",
          permission: "engineering.read",
        },
        {
          name: "Pipeline assets",
          icon: Layers3,
          path: root + "/assets",
          permission: "engineering.read",
        },
      ],
    },
    {
      title: "Engineering",
      items: [
        {
          name: "Assessments",
          icon: ChartNoAxesCombined,
          path: root + "/assessments",
          permission: "engineering.read",
        },
        {
          name: "3D Asset Explorer",
          icon: Box,
          path: root + "/explorer",
          permission: "engineering.read",
        },
        {
          name: "Reports",
          icon: FileDown,
          path: root + "/reports",
          permission: "engineering.read",
        },
      ],
    },
    {
      title: "Account",
      items: [
        { name: "My profile", icon: UserRound, path: "/app/profile" },
        { name: "Plan & Usage", icon: WalletCards, path: root + "/billing" },
        { name: "Settings", icon: Settings, path: "/security" },
      ],
    },
  ];
  if (!personal && permissions.includes("team.read"))
    groups.splice(2, 0, {
      title: "Company",
      items: [
        { name: "Team", icon: UsersRound, path: root + "/team" },
        ...(permissions.includes("organisation.manage")
          ? [{ name: "Organisation settings", icon: Settings, path: root + "/settings" }]
          : []),
      ],
    });
  function navigation(compact: boolean) {
    return (
      <nav aria-label="Workspace navigation">
        {permissions.includes("engineering.write") && permissions.includes("engineering.read") && (
          <Link
            to="/app/workspaces/$organisationId/assessments"
            params={{ organisationId }}
            search={{}}
            className="engineering-nav-primary"
            title={compact ? "New Prediction" : undefined}
            onClick={() => setOpen(false)}
          >
            <Plus size={18} aria-hidden="true" />{" "}
            <span className={compact ? "sr-only" : ""}>New Prediction</span>
          </Link>
        )}
        {groups.map((group) => (
          <section key={group.title}>
            <h2 className={compact ? "sr-only" : "engineering-nav-heading"}>{group.title}</h2>
            {group.items.map(({ name, icon: Icon, path, soon, permission }) =>
              permission && !permissions.includes(permission) ? null : soon ? (
                <button
                  key={name}
                  type="button"
                  disabled
                  title={name + " — Coming soon"}
                  className="engineering-nav-link engineering-nav-soon"
                >
                  <Icon size={18} />
                  {!compact && (
                    <>
                      <span>{name}</span>
                      <small>Coming soon</small>
                    </>
                  )}
                </button>
              ) : (
                <Link
                  key={name}
                  to={path as typeof root}
                  params={{ organisationId }}
                  search={{}}
                  activeOptions={{ exact: true }}
                  activeProps={{ className: "engineering-nav-link is-active" }}
                  className="engineering-nav-link"
                  title={compact ? name : undefined}
                  onClick={() => setOpen(false)}
                >
                  <Icon size={18} />
                  {compact ? <span className="sr-only">{name}</span> : name}
                </Link>
              ),
            )}
          </section>
        ))}
      </nav>
    );
  }
  return (
    <>
      <aside className={"engineering-sidebar " + (collapsed ? "is-collapsed" : "")}>
        <div className="engineering-sidebar-heading">
          {!collapsed && <span>Engineering workspace</span>}
          <Button
            variant="ghost"
            size="icon"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed}
            onClick={() => setCollapsed(!collapsed)}
          >
            <ChevronLeft size={16} className={collapsed ? "rotate-180" : ""} />
          </Button>
        </div>
        {navigation(collapsed)}
        {!collapsed && (
          <div className="engineering-sidebar-footer">
            FAIP <span>Engineering intelligence</span>
          </div>
        )}
      </aside>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger asChild>
          <Button variant="outline" className="engineering-mobile-trigger">
            <Menu size={18} /> Navigation
          </Button>
        </SheetTrigger>
        <SheetContent side="left" className="engineering-shell engineering-mobile-drawer">
          <SheetTitle className="mb-6 text-lg font-semibold text-white">FAIP workspace</SheetTitle>
          {navigation(false)}
        </SheetContent>
      </Sheet>
    </>
  );
}
