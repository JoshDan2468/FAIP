import { useRef, useState } from "react";
import { ArrowUpRight } from "lucide-react";

const capabilities = [
  {
    id: "workspaces",
    label: "Organisation workspaces",
    status: "Available now",
    title: "A clear home for your team.",
    body: "Create an organisation, switch between the workspaces you belong to, and keep each team's information within its own workspace.",
    nodes: ["Your account", "Organisation", "Shared workspace"],
    note: "Workspace overview and organisation settings are available today.",
  },
  {
    id: "teams",
    label: "Team access & security",
    status: "Available now",
    title: "The right people. The right access.",
    body: "Invite colleagues and assign organisation roles. Use account verification and optional authenticator protection to support responsible access.",
    nodes: ["Invite a colleague", "Assign a role", "Work together"],
    note: "Owner, administrator, engineer and viewer roles have defined permissions.",
  },
  {
    id: "scenarios",
    label: "Assets & operating scenarios",
    status: "Planned workflow",
    title: "Give operating context a structure.",
    body: "The planned engineering workflow connects pipeline records with operating inputs and scenario context, building on the organisation foundation.",
    nodes: ["Pipeline context", "Operating inputs", "Scenario record"],
    note: "Asset and scenario management are planned capabilities.",
  },
  {
    id: "assessments",
    label: "Assessment & reporting",
    status: "Validation required",
    title: "Evidence before conclusions.",
    body: "Assessment history, scenario comparison and technical reporting form the product direction. Prediction access depends on engineering validation by the model owner.",
    nodes: ["Scenario context", "Engineering review", "Documented findings"],
    note: "Customer-facing predictions are unavailable while validation is outstanding.",
  },
];

export function CapabilitiesSection() {
  const [selected, setSelected] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const active = capabilities[selected]!;
  function move(event: React.KeyboardEvent, index: number) {
    let next = index;
    if (event.key === "ArrowDown" || event.key === "ArrowRight")
      next = (index + 1) % capabilities.length;
    else if (event.key === "ArrowUp" || event.key === "ArrowLeft")
      next = (index + capabilities.length - 1) % capabilities.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = capabilities.length - 1;
    else return;
    event.preventDefault();
    setSelected(next);
    tabs.current[next]?.focus();
  }
  return (
    <section id="capabilities" className="landing-chapter landing-capabilities">
      <div className="landing-width">
        <div className="landing-section-heading">
          <p className="landing-eyebrow">03 / Platform capabilities</p>
          <h2>
            A foundation for
            <br />
            <em>engineering context.</em>
          </h2>
          <p>Explore what you can use today, and where the engineering workspace is heading.</p>
        </div>
        <div className="landing-capability-layout">
          <div
            role="tablist"
            aria-label="Platform capabilities"
            aria-orientation="vertical"
            className="landing-capability-tabs"
          >
            {capabilities.map((item, index) => (
              <button
                key={item.id}
                id={`tab-${item.id}`}
                role="tab"
                aria-selected={selected === index}
                aria-controls={`panel-${item.id}`}
                tabIndex={selected === index ? 0 : -1}
                ref={(element) => {
                  tabs.current[index] = element;
                }}
                onClick={() => setSelected(index)}
                onKeyDown={(event) => move(event, index)}
              >
                <span className="landing-tab-index">0{index + 1}</span>
                <span>
                  {item.label}
                  <small>{item.status}</small>
                </span>
                <ArrowUpRight aria-hidden="true" />
              </button>
            ))}
          </div>
          <div
            role="tabpanel"
            id={`panel-${active.id}`}
            aria-labelledby={`tab-${active.id}`}
            tabIndex={0}
            className="landing-capability-panel"
            key={active.id}
          >
            <span className="landing-status">{active.status}</span>
            <h3>{active.title}</h3>
            <p>{active.body}</p>
            <ol className="landing-flow-map" aria-label="Illustrative workflow">
              {active.nodes.map((node) => (
                <li key={node}>
                  <span aria-hidden="true" />
                  <span>{node}</span>
                </li>
              ))}
            </ol>
            <p className="landing-capability-note">{active.note}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
