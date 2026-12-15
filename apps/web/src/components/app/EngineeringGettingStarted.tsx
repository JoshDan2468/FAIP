import { Check, Circle, ClipboardCheck } from "lucide-react";
import { Link } from "@tanstack/react-router";

type Props = {
  organisationId: string;
  profileComplete: boolean;
  projectCount: number;
  assetCount: number;
  canCreateProject: boolean;
  canCreateAsset: boolean;
};

export function EngineeringGettingStarted({
  organisationId,
  profileComplete,
  projectCount,
  assetCount,
  canCreateProject,
  canCreateAsset,
}: Props) {
  const params = { organisationId };
  const profileHref = !profileComplete ? "/app/profile" : undefined;
  const projectHref =
    !projectCount && canCreateProject ? "/app/workspaces/$organisationId/projects" : undefined;
  const assetHref =
    !assetCount && canCreateAsset
      ? projectCount > 0
        ? "/app/workspaces/$organisationId/assets"
        : canCreateProject
          ? "/app/workspaces/$organisationId/projects"
          : undefined
      : undefined;
  const assetSearch = !assetCount && canCreateAsset && projectCount > 0 ? { create: true } : {};
  const items = [
    {
      label: "Complete professional profile",
      complete: profileComplete,
      href: profileHref,
      to: "/app/profile" as const,
      action: "Complete profile",
    },
    {
      label: "Create your first engineering project",
      complete: projectCount > 0,
      href: projectHref,
      to: "/app/workspaces/$organisationId/projects" as const,
      action: "Create project",
    },
    {
      label: "Add your first pipeline asset",
      complete: assetCount > 0,
      href: assetHref,
      to:
        assetHref === "/app/workspaces/$organisationId/assets"
          ? ("/app/workspaces/$organisationId/assets" as const)
          : ("/app/workspaces/$organisationId/projects" as const),
      search: assetSearch,
      action: projectCount > 0 ? "Add asset" : "Create a project first",
    },
  ];

  return (
    <section className="engineering-checklist" aria-labelledby="engineering-checklist-title">
      <div className="engineering-checklist-heading">
        <div>
          <p className="engineering-eyebrow">Getting started</p>
          <h3 id="engineering-checklist-title">Build your engineering workspace</h3>
        </div>
        <ClipboardCheck aria-hidden="true" size={20} />
      </div>
      <ul>
        {items.map((item) => (
          <li key={item.label} className={item.complete ? "is-complete" : ""}>
            {item.complete ? (
              <Check aria-hidden="true" size={17} />
            ) : (
              <Circle aria-hidden="true" size={17} />
            )}
            <span>{item.label}</span>
            {item.complete ? (
              <span className="engineering-checklist-state">Complete</span>
            ) : item.href ? (
              <Link
                to={item.to}
                params={item.to === "/app/profile" ? {} : params}
                search={"search" in item ? item.search : {}}
              >
                {item.action}
              </Link>
            ) : (
              <span className="engineering-checklist-state">Not available for your role</span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
