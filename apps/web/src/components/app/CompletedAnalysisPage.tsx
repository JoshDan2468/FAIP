import { Link } from "@tanstack/react-router";
import {
  Activity,
  ArrowUpRight,
  Box,
  CalendarDays,
  Check,
  ChevronRight,
  CircleCheck,
  ClipboardList,
  FileText,
  Info,
  Layers3,
  LineChart,
  ShieldAlert,
  Thermometer,
  Waves,
} from "lucide-react";
import { modelInputSpecification } from "@faip/contracts";
import type { CompletedAnalysis } from "@/lib/assessment-results";
import { dateTime } from "@/lib/engineering";
import { AnalysisPipelinePanel } from "./AnalysisPipelinePanel";
import { TransientAnalysisChart } from "./TransientAnalysisChart";
import { EngineeringReportExport } from "./EngineeringReportExport";
import { fieldLabels } from "./ScenarioInputEditor";
import "./completed-analysis.css";

export function CompletedAnalysisPage({ assessment, project, asset }: CompletedAnalysis) {
  const output = assessment.modelOutputSnapshot;
  if (assessment.status !== "completed" || !output) return null;
  const params = { organisationId: assessment.organisationId };
  const risk = output.riskLabel.toLowerCase();
  const conditions = ["T_inlet", "P_inlet", "Q_gas", "Q_oil", "Q_water", "T_seawater"] as const;
  return (
    <div className="completed-analysis">
      <nav aria-label="Analysis breadcrumb" className="analysis-breadcrumb">
        <Link to="/app/workspaces/$organisationId/assessments" params={params}>
          Analyses
        </Link>
        <ChevronRight aria-hidden="true" size={14} />
        {asset ? (
          <Link
            to="/app/workspaces/$organisationId/assets"
            params={params}
            search={{ id: asset.id }}
          >
            {asset.name}
          </Link>
        ) : (
          <span>Saved analysis</span>
        )}
        <ChevronRight aria-hidden="true" size={14} />
        <span aria-current="page">Analysis results</span>
      </nav>
      <header className="analysis-page-heading">
        <div>
          <h1>Hydrate Risk Analysis</h1>
          <p>
            {asset?.name ?? "Saved pipeline analysis"}
            {project && (
              <>
                <span aria-hidden="true">·</span>
                {project.name}
              </>
            )}
            <span aria-hidden="true">·</span>Revision {assessment.sourceScenarioRevision}
          </p>
        </div>
        <div className="analysis-execution-heading">
          <span className="analysis-completed">
            <CircleCheck size={16} aria-hidden="true" /> Completed
          </span>
          <div>
            <p>
              <CalendarDays size={14} aria-hidden="true" />{" "}
              {assessment.completedAt
                ? dateTime(assessment.completedAt)
                : "Completion date unavailable"}
            </p>
            <p>FAIP Research Model v2.1</p>
          </div>
          <EngineeringReportExport
            key={`${assessment.organisationId}:${assessment.id}`}
            organisationId={assessment.organisationId}
            assessmentId={assessment.id}
          />
        </div>
      </header>
      <nav aria-label="Analysis sections" className="analysis-section-links">
        <a href="#analysis-overview">
          <Activity size={17} aria-hidden="true" />
          Overview
        </a>
        <a href="#analysis-visualization">
          <Box size={17} aria-hidden="true" />
          3D visualization
        </a>
        <a href="#analysis-transient">
          <LineChart size={17} aria-hidden="true" />
          Technical charts
        </a>
        <a href="#analysis-conditions">
          <ClipboardList size={17} aria-hidden="true" />
          Input data
        </a>
        <a href="#analysis-limitations">
          <ShieldAlert size={17} aria-hidden="true" />
          Model &amp; limitations
        </a>
      </nav>
      <p className="analysis-research-notice">
        <Info size={16} aria-hidden="true" />
        <span>
          <strong>Research demonstration.</strong> Model outputs are not validated for operational
          engineering decisions. Model units and operating limits remain unconfirmed.
        </span>
      </p>

      <div className="analysis-primary-grid" id="analysis-overview">
        <aside className="analysis-result-sidebar">
          <section className="analysis-surface" aria-labelledby="model-results-heading">
            <h2 id="model-results-heading">
              <Activity aria-hidden="true" size={18} />
              Model results
            </h2>
            <div className={`analysis-overall-risk risk-${risk}`}>
              <span>Overall hydrate risk</span>
              <strong>{output.riskLabel}</strong>
              <span className="analysis-classification">
                Model classification {output.classification}
              </span>
            </div>
            <dl className="analysis-key-values">
              <div>
                <dt>Hydrate flag</dt>
                <dd>{output.hydrateFlag ? "Detected" : "Not detected"}</dd>
              </div>
              <div>
                <dt>
                  Severity score <small>(raw)</small>
                </dt>
                <dd>{String(output.severity)}</dd>
              </div>
              <div>
                <dt>
                  Max subcooling <small>(unit unconfirmed)</small>
                </dt>
                <dd>{String(output.maxSubcooling)}</dd>
              </div>
              <div>
                <dt>Transient samples</dt>
                <dd>{output.transient.time.length}</dd>
              </div>
            </dl>
          </section>
          <section className="analysis-surface" aria-labelledby="analysis-asset-heading">
            <h2 id="analysis-asset-heading">
              <Layers3 aria-hidden="true" size={18} />
              Asset overview
            </h2>
            {asset ? (
              <dl className="analysis-key-values asset-key-values">
                <div>
                  <dt>Pipeline</dt>
                  <dd>{asset.name}</dd>
                </div>
                <div>
                  <dt>Outer diameter</dt>
                  <dd>{asset.specifications.outerDiameterMm} mm</dd>
                </div>
                <div>
                  <dt>Wall thickness</dt>
                  <dd>{asset.specifications.wallThicknessMm} mm</dd>
                </div>
                <div>
                  <dt>Material</dt>
                  <dd>{asset.material}</dd>
                </div>
                <div>
                  <dt>Asset revision</dt>
                  <dd>Rev. {asset.version}</dd>
                </div>
              </dl>
            ) : (
              <p className="analysis-small-note">
                The current asset is unavailable. Your saved model results and submitted conditions
                remain preserved.
              </p>
            )}
            {asset && (
              <p className="analysis-small-note">
                Current saved asset properties; geometry was not frozen with the analysis.
              </p>
            )}
          </section>
        </aside>
        <section
          className="analysis-visualization"
          id="analysis-visualization"
          aria-label="Interactive 3D pipeline visualization"
        >
          <AnalysisPipelinePanel
            key={`${assessment.organisationId}:${assessment.id}:${assessment.assetId}`}
            assessment={assessment}
          />
        </section>
      </div>

      <div className="analysis-secondary-grid">
        <section
          className="analysis-surface analysis-transient"
          id="analysis-transient"
          aria-labelledby="analysis-transient-heading"
        >
          <h2 id="analysis-transient-heading">
            <LineChart aria-hidden="true" size={18} />
            Transient analysis
          </h2>
          <div className="analysis-chart-legend">
            <span>
              <i />
              Returned temperature
            </span>
            <span>
              <i className="equilibrium" />
              Hydrate equilibrium
            </span>
          </div>
          <TransientAnalysisChart assessment={assessment} />
          <p className="analysis-chart-axis-note">
            Model time →<span>Time and temperature units unconfirmed</span>
          </p>
        </section>
        <section
          className="analysis-surface analysis-conditions"
          id="analysis-conditions"
          aria-labelledby="analysis-conditions-heading"
        >
          <h2 id="analysis-conditions-heading">
            <Thermometer aria-hidden="true" size={18} />
            Submitted operating conditions
          </h2>
          <dl className="analysis-condition-grid">
            {conditions.map((name) => (
              <div key={name}>
                <dt>{fieldLabels[name]}</dt>
                <dd>{String(assessment.inputSnapshot[name])}</dd>
              </div>
            ))}
          </dl>
          <p className="analysis-small-note">
            Exact immutable model inputs. Values shown in their submitted model basis; no unit
            conversion applied.
          </p>
          <details className="analysis-all-inputs">
            <summary>Review all 18 submitted parameters and sources</summary>
            <dl>
              {modelInputSpecification.map(({ name }) => (
                <div key={name}>
                  <dt>{fieldLabels[name]}</dt>
                  <dd>
                    <strong>{String(assessment.inputSnapshot[name])}</strong>
                    <span>{assessment.inputProvenanceSnapshot[name]}</span>
                  </dd>
                </div>
              ))}
            </dl>
          </details>
        </section>
      </div>
      <div className="analysis-footer-grid">
        <section
          className="analysis-surface analysis-summary"
          aria-labelledby="analysis-summary-heading"
        >
          <h2 id="analysis-summary-heading">
            <Waves size={18} aria-hidden="true" />
            Engineering analysis summary
          </h2>
          <ul>
            <li>
              <Check size={15} aria-hidden="true" />
              Actual model execution completed and saved.
            </li>
            <li>
              <Check size={15} aria-hidden="true" />
              {output.transient.time.length} returned transient samples are available above.
            </li>
            <li>
              <Check size={15} aria-hidden="true" />
              Inputs and results reopen from analysis history.
            </li>
          </ul>
          <p>Raw severity is a model output, not a percentage, probability or confidence score.</p>
        </section>
        <section
          className="analysis-surface analysis-limitations"
          id="analysis-limitations"
          aria-labelledby="analysis-limitations-heading"
        >
          <h2 id="analysis-limitations-heading">
            <Info size={18} aria-hidden="true" />
            Model &amp; visualization limitations
          </h2>
          <p>
            The scene illustrates the associated asset. It does not predict hydrate locations,
            blockage distribution, spatial temperatures or operational recommendations. Structural
            sample layers and the subsea setting are illustrative.
          </p>
          <details>
            <summary>Scientific information</summary>
            <p>
              Input definitions, scientific ranges and model units await approval. Returned hydrate
              flags and risk classifications are research outputs, not field-confirmed conditions.
              The chart uses returned temporal samples, not a spatial pipeline profile.
            </p>
          </details>
        </section>
        <section
          className="analysis-surface analysis-reports"
          aria-labelledby="analysis-reports-heading"
        >
          <h2 id="analysis-reports-heading">
            <FileText size={18} aria-hidden="true" />
            Reports
          </h2>
          <p>
            Export a PDF of the saved results, submitted parameters, technical chart and available
            pipeline views using Export Report above. No model rerun is required.
          </p>
          <Link to="/app/workspaces/$organisationId/reports" params={params}>
            Input-review PDF exports <ArrowUpRight size={14} aria-hidden="true" />
          </Link>
        </section>
      </div>
    </div>
  );
}
