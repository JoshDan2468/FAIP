import { Link } from "@tanstack/react-router";
import { ArrowUpRight, ClipboardCheck, FileClock, FolderOpen, Layers3, Plus } from "lucide-react";
import type { EngineeringSummary } from "@faip/contracts";
import { dateTime } from "@/lib/engineering";

export function EngineeringOverview({
  organisationId,
  personal,
  canCreateProject,
  canCreateAsset,
  displayName,
  profileComplete,
  data,
}: {
  organisationId: string;
  personal: boolean;
  canCreateProject: boolean;
  canCreateAsset: boolean;
  displayName?: string | null;
  profileComplete: boolean;
  data: Pick<EngineeringSummary, "projects" | "assets"> &
    Partial<Pick<EngineeringSummary, "scenarios" | "assessments">>;
}) {
  const params = { organisationId };
  const recentScenarios = data.scenarios?.recent ?? [];
  const recentAssessments = data.assessments?.recent ?? [];
  const preferredName = displayName
    ?.trim()
    .replace(/^(?:dr|prof|eng|mr|mrs|ms)\.?\s+/i, "")
    .split(/\s+/)[0];
  return (
    <div className="engineering-overview">
      <section className="engineering-overview-intro">
        <div>
          <p className="engineering-eyebrow">
            {personal ? "Personal engineering workspace" : "Company engineering workspace"}
          </p>
          <h2>Engineering overview</h2>
          <p>
            {preferredName ? `Welcome, ${preferredName}. ` : ""}Review your engineering work and
            prepare your next prediction.
          </p>
        </div>
        <div className="engineering-overview-actions">
          {canCreateProject && (
            <Link
              className="engineering-action"
              to="/app/workspaces/$organisationId/assessments"
              params={params}
              search={{}}
            >
              <Plus size={16} aria-hidden="true" /> New Prediction
            </Link>
          )}
          {canCreateProject && (
            <Link
              className="engineering-action engineering-action-secondary"
              to="/app/workspaces/$organisationId/projects"
              params={params}
              search={{}}
            >
              <Plus size={16} /> New project
            </Link>
          )}
          {canCreateAsset && (
            <Link
              className="engineering-action engineering-action-secondary"
              to="/app/workspaces/$organisationId/assets"
              params={params}
              search={{ create: true }}
            >
              <Plus size={16} /> New asset
            </Link>
          )}
        </div>
      </section>
      {!profileComplete && (
        <p className="engineering-profile-note">
          Your professional profile is optional. <Link to="/app/profile">Complete profile</Link>{" "}
          when convenient.
        </p>
      )}
      <section aria-label="Workspace records" className="engineering-metrics">
        <div className="engineering-metric">
          <FolderOpen aria-hidden="true" />
          <span>Projects</span>
          <strong>{data.projects.count}</strong>
          <p>Engineering scopes in this workspace</p>
        </div>
        <div className="engineering-metric">
          <Layers3 aria-hidden="true" />
          <span>Pipeline assets</span>
          <strong>{data.assets.count}</strong>
          <p>Saved asset specifications</p>
        </div>
        <div className="engineering-metric">
          <ClipboardCheck aria-hidden="true" />
          <span>Assessments</span>
          <strong>{data.assessments?.count ?? "Unavailable"}</strong>
          <p>
            {data.assessments
              ? "Saved input snapshots, not completed predictions"
              : "Assessment count unavailable"}
          </p>
        </div>
      </section>
      <p className="engineering-workflow-note">
        Prediction preparation uses a saved project, pipeline asset and operating scenario. Model
        execution remains subject to scientific authorization.
      </p>
      <div className="engineering-record-grid">
        <section className="engineering-panel">
          <div className="engineering-panel-heading">
            <h3>Recent projects</h3>
            <Link to="/app/workspaces/$organisationId/projects" params={params} search={{}}>
              View all <ArrowUpRight size={15} />
            </Link>
          </div>
          {data.projects.recent.length ? (
            <ul className="engineering-records">
              {data.projects.recent.map((project) => (
                <li key={project.id}>
                  <FolderOpen size={18} />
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
                  <ArrowUpRight size={15} />
                </li>
              ))}
            </ul>
          ) : (
            <div className="engineering-empty">
              <FolderOpen aria-hidden="true" />
              <h4>No projects yet</h4>
              <p>
                {canCreateProject
                  ? "Create a project to organise your engineering work."
                  : "Projects shared with your workspace will appear here."}
              </p>
              {canCreateProject && (
                <Link
                  className="engineering-empty-link"
                  to="/app/workspaces/$organisationId/projects"
                  params={params}
                  search={{}}
                >
                  Create a project <ArrowUpRight size={15} />
                </Link>
              )}
            </div>
          )}
        </section>
        <section className="engineering-panel">
          <div className="engineering-panel-heading">
            <h3>Recent pipeline assets</h3>
            <Link to="/app/workspaces/$organisationId/assets" params={params} search={{}}>
              View all <ArrowUpRight size={15} />
            </Link>
          </div>
          {data.assets.recent.length ? (
            <ul className="engineering-records">
              {data.assets.recent.map((asset) => (
                <li key={asset.id}>
                  <Layers3 size={18} />
                  <Link
                    to="/app/workspaces/$organisationId/assets"
                    params={params}
                    search={{ id: asset.id }}
                  >
                    <strong>{asset.name}</strong>
                    <span>
                      {asset.status} · Updated {new Date(asset.updatedAt).toLocaleDateString()}
                    </span>
                  </Link>
                  <ArrowUpRight size={15} />
                </li>
              ))}
            </ul>
          ) : (
            <div className="engineering-empty">
              <Layers3 aria-hidden="true" />
              <h4>No pipeline assets yet</h4>
              <p>
                {canCreateAsset
                  ? "Add a project, then capture your pipeline asset specifications."
                  : "Assets available to your workspace will appear here."}
              </p>
              {canCreateAsset && (
                <Link
                  className="engineering-empty-link"
                  to={
                    data.projects.count
                      ? "/app/workspaces/$organisationId/assets"
                      : "/app/workspaces/$organisationId/projects"
                  }
                  params={params}
                  search={data.projects.count ? { create: true } : {}}
                >
                  {data.projects.count ? "Add a pipeline asset" : "Create a project first"}{" "}
                  <ArrowUpRight size={15} />
                </Link>
              )}
            </div>
          )}
        </section>
        <section className="engineering-panel">
          <div className="engineering-panel-heading">
            <h3>Recent operating scenarios</h3>
            <Link
              to="/app/workspaces/$organisationId/assets"
              params={params}
              search={{ section: "scenarios" }}
            >
              View assets <ArrowUpRight size={15} />
            </Link>
          </div>
          {recentScenarios.length ? (
            <ul className="engineering-records">
              {recentScenarios.map((scenario) => (
                <li key={scenario.id}>
                  <FileClock size={18} />
                  <Link
                    to="/app/workspaces/$organisationId/assets"
                    params={params}
                    search={{ id: scenario.assetId, scenarioId: scenario.id, section: "scenarios" }}
                  >
                    <strong>{scenario.name}</strong>
                    <span>
                      Draft · {scenario.providedInputCount}/18 inputs · Updated{" "}
                      {dateTime(scenario.updatedAt)}
                    </span>
                  </Link>
                  <ArrowUpRight size={15} />
                </li>
              ))}
            </ul>
          ) : (
            <div className="engineering-empty">
              <FileClock />
              <h4>No operating scenarios yet</h4>
              <p>Saved draft scenarios for active pipeline assets will appear here.</p>
            </div>
          )}
        </section>
        <section className="engineering-panel">
          <div className="engineering-panel-heading">
            <h3>Recent assessments</h3>
            <Link to="/app/workspaces/$organisationId/assessments" params={params} search={{}}>
              View assessments <ArrowUpRight size={15} />
            </Link>
          </div>
          {recentAssessments.length ? (
            <ul className="engineering-records">
              {recentAssessments.map((assessment) => (
                <li key={assessment.id}>
                  <ClipboardCheck size={18} />
                  <Link
                    to="/app/workspaces/$organisationId/assets"
                    params={params}
                    search={{
                      id: assessment.assetId,
                      projectId: assessment.projectId,
                      scenarioId: assessment.scenarioId,
                      section: "scenarios",
                    }}
                  >
                    <strong>Scenario revision {assessment.sourceScenarioRevision}</strong>
                    <span>
                      {assessment.status.replaceAll("_", " ")} · Prepared{" "}
                      {dateTime(assessment.createdAt)}
                    </span>
                  </Link>
                  <ArrowUpRight size={15} />
                </li>
              ))}
            </ul>
          ) : (
            <div className="engineering-empty">
              <ClipboardCheck />
              <h4>No assessments prepared</h4>
              <p>
                Prepare inputs from a saved scenario. These records are assessments, not completed
                predictions.
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
