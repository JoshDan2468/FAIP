import { Link } from "@tanstack/react-router";
import type { CustomerSubscriptionSummary, EngineeringSummary } from "@faip/contracts";
import { Button } from "@/components/ui/button";
import { useProjectCreate } from "@/components/app/ProjectCreateContext";

type BillingOverview = CustomerSubscriptionSummary;

const iconRoot = "/icons/fluent-emoji-3d";

function FluentIcon({ src, className = "" }: { src: string; className?: string }) {
  return (
    <img
      src={`${iconRoot}/${src}`}
      alt=""
      aria-hidden="true"
      className={`engineering-fluent-icon ${className}`}
      width={48}
      height={48}
      loading="lazy"
      decoding="async"
    />
  );
}

export function EngineeringOverview({
  organisationId,
  canCreateProject,
  displayName,
  data,
  billing,
}: {
  organisationId: string;
  personal: boolean;
  canCreateProject: boolean;
  canCreateAsset: boolean;
  displayName?: string | null;
  profileComplete: boolean;
  data: Pick<EngineeringSummary, "projects" | "assets"> &
    Partial<Pick<EngineeringSummary, "scenarios" | "assessments">>;
  billing?: BillingOverview | null;
}) {
  const params = { organisationId };
  const { openProjectCreate } = useProjectCreate();
  const preferredName = displayName
    ?.trim()
    .replace(/^(?:dr|prof|eng|mr|mrs|ms)\.?\s+/i, "")
    .split(/\s+/)[0];
  const subscription = billing?.subscription;
  const planName = subscription
    ? {
        free: "Free plan",
        professional_team: "Professional Team",
        enterprise: "Enterprise",
      }[subscription.planCode]
    : undefined;

  return (
    <div className="engineering-overview">
      <section className="engineering-overview-intro" aria-labelledby="engineering-overview-title">
        <div className="engineering-overview-copy">
          <h2 id="engineering-overview-title">
            {preferredName ? `Welcome, ${preferredName}` : "Engineering overview"}
          </h2>
          <p>Your engineering workspace</p>
        </div>
        {canCreateProject && (
          <Button
            className="engineering-action-secondary"
            onClick={(event) => openProjectCreate(event.currentTarget)}
          >
            Create project
          </Button>
        )}
      </section>

      <section aria-label="Workspace summary" className="engineering-metrics">
        <article className="engineering-metric">
          <FluentIcon src="projects-briefcase.png" />
          <div>
            <span>Projects</span>
            <strong>{data.projects.count}</strong>
            <p>Saved projects</p>
          </div>
        </article>
        <article className="engineering-metric">
          <FluentIcon src="prediction-chart.png" />
          <div>
            <span>Predictions</span>
            <strong aria-label="Prediction count unavailable">—</strong>
            <p title="Prediction count unavailable">Count unavailable</p>
          </div>
        </article>
        <article className="engineering-metric">
          <FluentIcon src="pipeline-flow.svg" />
          <div>
            <span>Pipeline assets</span>
            <strong>{data.assets.count}</strong>
            <p>Registered assets</p>
          </div>
        </article>
        <article className="engineering-metric">
          <FluentIcon src="reports-page.png" />
          <div>
            <span>Reports</span>
            <strong aria-label="Report count unavailable">—</strong>
            <p title="Report count unavailable">Count unavailable</p>
          </div>
        </article>
      </section>

      <section className="engineering-dashboard-hero" aria-labelledby="engineering-hero-title">
        <div className="engineering-dashboard-hero-copy">
          <h3 id="engineering-hero-title">
            {data.projects.count || data.assets.count || data.assessments?.count
              ? "Continue your flow assurance work."
              : "Start your first flow assurance analysis."}
          </h3>
          <p>Prepare your pipeline operating conditions and review the inputs for a prediction.</p>
          {canCreateProject && (
            <Button asChild className="engineering-hero-action">
              <Link
                to="/app/workspaces/$organisationId/assessments"
                params={params}
                search={{ new: true }}
              >
                New prediction
              </Link>
            </Button>
          )}
        </div>
      </section>

      <div className="engineering-record-grid">
        <section className="engineering-panel engineering-projects-panel">
          <div className="engineering-panel-heading">
            <h3>Recent projects</h3>
            <Button asChild variant="outline" size="sm">
              <Link to="/app/workspaces/$organisationId/projects" params={params} search={{}}>
                View projects
              </Link>
            </Button>
          </div>
          {data.projects.recent.length ? (
            <ul className="engineering-records">
              {data.projects.recent.map((project) => (
                <li key={project.id}>
                  <Link
                    to="/app/workspaces/$organisationId/projects"
                    params={params}
                    search={{ id: project.id }}
                  >
                    <strong>{project.name}</strong>
                    <span>
                      {project.status} · Updated {new Date(project.updatedAt).toLocaleDateString()}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div className="engineering-empty">
              <FluentIcon src="projects-briefcase.png" />
              <h4>No projects yet</h4>
              <p>
                {canCreateProject
                  ? "Your saved engineering projects will appear here."
                  : "Projects shared with this workspace will appear here."}
              </p>
              {canCreateProject && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={(event) => openProjectCreate(event.currentTarget)}
                >
                  Create project
                </Button>
              )}
            </div>
          )}
        </section>

        <section className="engineering-panel engineering-subscription-panel">
          <div className="engineering-panel-heading">
            <h3>Your plan</h3>
            <span className="engineering-plan-badge">
              {!billing
                ? "Plan unavailable"
                : subscription
                  ? (planName ?? "Plan details unavailable")
                  : "No subscription"}
            </span>
          </div>
          {!billing ? (
            <div className="engineering-empty engineering-billing-empty">
              <p>Plan details are unavailable right now.</p>
            </div>
          ) : (
            <div className="engineering-plan-content">
              <div className="engineering-plan-explore">
                <div className="engineering-plan-explore-heading">
                  <h4>Explore FAIP</h4>
                  <FluentIcon src="credit-card.png" />
                </div>
                <p>Manage your workspace and review available subscription options.</p>
                <Button asChild className="engineering-plan-action">
                  <Link to="/app/workspaces/$organisationId/billing" params={params}>
                    View plans
                  </Link>
                </Button>
              </div>
              <div className="engineering-plan-next-step">
                <FluentIcon src="assessment-clipboard.png" />
                <span>
                  <strong>Prepare your next analysis</strong>
                  <small>Review your engineering data first.</small>
                </span>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
