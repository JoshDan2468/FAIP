import { useState } from "react";
import { Link, useRouter } from "@tanstack/react-router";
import { ChevronDown, Menu, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LogoLink } from "@/components/brand/Logo";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import type { CustomerSubscriptionSummary } from "@faip/contracts";

type WorkspaceOption = { id: string; name: string; workspaceKind?: string };
type Props = {
  organisationId: string;
  workspaceName?: string;
  personal: boolean;
  permissions: readonly string[];
  organisations?: readonly WorkspaceOption[];
  billing?: CustomerSubscriptionSummary | null;
};
type NavigationItem = {
  name: string;
  icon: string;
  path: string;
  permission?: string;
};

const iconRoot = "/icons/fluent-emoji-3d";

export function WorkspaceNavigation({
  organisationId,
  workspaceName = "Workspace",
  personal,
  permissions,
  organisations = [],
  billing,
}: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const root = "/app/workspaces/$organisationId" as const;
  const workspaceItems: NavigationItem[] = [
    { name: "Dashboard", icon: "dashboard-bar-chart.png", path: root },
    {
      name: "Projects",
      icon: "projects-briefcase.png",
      path: `${root}/projects`,
      permission: "engineering.read",
    },
    {
      name: "Predictions",
      icon: "prediction-chart.png",
      path: `${root}/assessments`,
      permission: "engineering.read",
    },
    {
      name: "Pipeline Assets",
      icon: "pipeline-flow.svg",
      path: `${root}/assets`,
      permission: "engineering.read",
    },
    {
      name: "Reports",
      icon: "reports-page.png",
      path: `${root}/reports`,
      permission: "engineering.read",
    },
  ];
  const organisationItems: NavigationItem[] = [
    {
      name: "Team management",
      icon: "team-people.png",
      path: `${root}/team`,
      permission: "team.read",
    },
    {
      name: "Organisation settings",
      icon: "settings-gear.png",
      path: `${root}/settings`,
      permission: "organisation.manage",
    },
  ];
  const accountItems: NavigationItem[] = [
    { name: "Plan & Usage", icon: "credit-card.png", path: `${root}/billing` },
    { name: "Settings", icon: "settings-gear.png", path: "/app/profile" },
  ];

  function closeDrawer() {
    setOpen(false);
  }

  function workspaceSelector() {
    return (
      <label className="engineering-workspace-picker">
        <img
          src={`${iconRoot}/profile-person.png`}
          alt=""
          aria-hidden="true"
          width={34}
          height={34}
        />
        <span className="engineering-workspace-picker-copy">
          <span>{personal ? "Personal workspace" : "Company workspace"}</span>
          <strong>{personal ? "Individual account" : workspaceName}</strong>
        </span>
        <ChevronDown size={15} aria-hidden="true" />
        <select
          aria-label="Switch workspace"
          value={organisationId}
          onChange={async (event) => {
            const id = event.target.value;
            router.options.context.queryClient.clear();
            await router.navigate({
              to: "/app/workspaces/$organisationId",
              params: { organisationId: id },
            });
            closeDrawer();
          }}
        >
          {!organisations.some((item) => item.id === organisationId) && (
            <option value={organisationId}>{workspaceName}</option>
          )}
          {organisations.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
      </label>
    );
  }

  function renderItems(items: NavigationItem[]) {
    return items.map((item) => {
      if (item.permission && !permissions.includes(item.permission)) return null;
      return (
        <li key={item.name}>
          <Link
            to={item.path as typeof root}
            params={{ organisationId }}
            search={{}}
            activeOptions={{ exact: item.name === "Dashboard" }}
            activeProps={{ className: "engineering-nav-link is-active" }}
            className="engineering-nav-link"
            onClick={closeDrawer}
          >
            <img
              src={`${iconRoot}/${item.icon}`}
              alt=""
              aria-hidden="true"
              className="engineering-nav-image"
              width={32}
              height={32}
            />
            {item.name}
          </Link>
          {item.name === "Pipeline Assets" && permissions.includes("engineering.read") && (
            <ul className="engineering-nav-sublist">
              <li>
                <Link
                  to="/app/workspaces/$organisationId/explorer"
                  params={{ organisationId }}
                  className="engineering-nav-sublink"
                  activeOptions={{ exact: true }}
                  activeProps={{ className: "engineering-nav-sublink is-active" }}
                  onClick={closeDrawer}
                >
                  <img
                    src={`${iconRoot}/pipeline-flow.svg`}
                    alt=""
                    aria-hidden="true"
                    className="engineering-nav-image engineering-nav-sublink-image"
                    width={24}
                    height={24}
                  />
                  <span>3D Asset Explorer</span>
                </Link>
              </li>
            </ul>
          )}
        </li>
      );
    });
  }

  const subscription = billing?.subscription;
  const planName = subscription
    ? {
        free: "Free plan",
        professional_team: "Professional Team",
        enterprise: "Enterprise",
      }[subscription.planCode]
    : undefined;

  function planSummary() {
    return (
      <div className="engineering-sidebar-plan">
        <img src={`${iconRoot}/credit-card.png`} alt="" aria-hidden="true" width={32} height={32} />
        <span>
          <strong>
            {!billing
              ? "Plan unavailable"
              : subscription
                ? (planName ?? "Plan details unavailable")
                : "Plan unavailable"}
          </strong>
          <small>
            {subscription
              ? subscription.status.replaceAll("_", " ")
              : "Subscription record unavailable"}
          </small>
        </span>
        <Link
          to="/app/workspaces/$organisationId/billing"
          params={{ organisationId }}
          className="engineering-sidebar-plan-action"
          onClick={closeDrawer}
        >
          View plans
        </Link>
      </div>
    );
  }

  function navigation() {
    const visibleOrganisationItems = !personal
      ? organisationItems.filter(
          (item) => !item.permission || permissions.includes(item.permission),
        )
      : [];
    return (
      <nav aria-label="Workspace navigation" className="engineering-primary-nav">
        {workspaceSelector()}
        {permissions.includes("engineering.write") && permissions.includes("engineering.read") && (
          <Link
            to="/app/workspaces/$organisationId/assessments"
            params={{ organisationId }}
            search={{ new: true }}
            className="engineering-nav-primary"
            onClick={closeDrawer}
          >
            <Plus size={18} aria-hidden="true" />
            <span>New Prediction</span>
          </Link>
        )}
        <div className="engineering-nav-group">
          <span className="engineering-nav-heading">Workspace</span>
          <ul className="engineering-nav-list">{renderItems(workspaceItems)}</ul>
          {visibleOrganisationItems.length > 0 && (
            <ul className="engineering-nav-list">{renderItems(visibleOrganisationItems)}</ul>
          )}
        </div>
        <div className="engineering-nav-group engineering-account-nav-group">
          <span className="engineering-nav-heading">Account</span>
          <ul className="engineering-nav-list">
            {renderItems(accountItems)}
            <li>
              <Link
                to="/app/workspaces/$organisationId/help"
                params={{ organisationId }}
                className="engineering-nav-link"
                activeOptions={{ exact: true }}
                activeProps={{ className: "engineering-nav-link is-active" }}
                onClick={closeDrawer}
              >
                <img
                  src={`${iconRoot}/help-book.png`}
                  alt=""
                  aria-hidden="true"
                  className="engineering-nav-image"
                  width={32}
                  height={32}
                />
                Help &amp; Support
              </Link>
            </li>
          </ul>
        </div>
        {planSummary()}
        <span className="engineering-sidebar-brand">HAMWALTECH SOLUTION</span>
      </nav>
    );
  }

  return (
    <>
      <aside className="engineering-sidebar">
        <div className="engineering-sidebar-heading">
          <LogoLink tone="light" size="sm" showSubtitle subtitleLayout="stacked" />
        </div>
        {navigation()}
      </aside>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger asChild>
          <Button variant="outline" className="engineering-mobile-trigger" aria-label="Menu">
            <Menu size={18} aria-hidden="true" /> <span>Menu</span>
          </Button>
        </SheetTrigger>
        <SheetContent side="left" className="engineering-shell engineering-mobile-drawer">
          <SheetTitle className="engineering-mobile-drawer-heading">
            <LogoLink tone="light" size="sm" showSubtitle subtitleLayout="stacked" />
          </SheetTitle>
          {navigation()}
        </SheetContent>
      </Sheet>
    </>
  );
}
