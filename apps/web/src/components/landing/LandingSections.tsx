import { Link } from "@tanstack/react-router";
import { ArrowUpRight, ArrowRight } from "lucide-react";
import { useId } from "react";
import "./chapter-motion.css";
export { CapabilitiesSection } from "./CapabilitiesSection";

function FlowRibbon({ className }: { className: string }) {
  const gradient = useId();
  return (
    <svg
      className={className}
      viewBox="0 0 1200 440"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={gradient} x2="1" y2=".65">
          <stop stopColor="#61ded5" stopOpacity="0" />
          <stop offset=".44" stopColor="#61ded5" stopOpacity=".63" />
          <stop offset=".72" stopColor="#4094b5" stopOpacity=".22" />
          <stop offset="1" stopColor="#4094b5" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path
        d="M-50 340C170 180 240 365 410 212S610 35 745 121 974 288 1250 76C987 306 846 234 735 148S559 105 430 238 167 211-50 364Z"
        fill={`url(#${gradient})`}
        opacity=".35"
      />
      <g fill="none" stroke={`url(#${gradient})`}>
        <path
          className="chapter-ribbon-flow"
          pathLength="1"
          d="M-50 340C170 180 240 365 410 212S610 35 745 121 974 288 1250 76"
          strokeWidth="2"
        />
        <path d="M-50 364C167 211 301 371 430 238S624 61 735 148 987 306 1250 76" />
        <path d="M-50 387C167 234 301 394 430 261S624 84 735 171 987 329 1250 99" opacity=".45" />
      </g>
    </svg>
  );
}

export function ChallengeSection() {
  return (
    <section id="challenge" className="landing-chapter landing-challenge">
      <div className="landing-width landing-challenge-layout">
        <div className="landing-section-heading">
          <p className="landing-eyebrow">01 / Below the surface</p>
          <h2>
            The conditions change.
            <br />
            <em>The responsibility stays.</em>
          </h2>
          <p>
            Subsea pipelines bring fluids through cold water and changing operating conditions.
            Pressure, temperature, composition and shutdown history all belong in the engineering
            conversation.
          </p>
        </div>
        <div className="landing-inspection">
          <div className="landing-inspection-heading">
            <span>Subsea pipeline / engineering context</span>
            <span>Illustrative</span>
          </div>
          <figure className="landing-pipeline-figure">
            <img
              src="/landing/flow-assurance-pipeline.jpg"
              alt="Conceptual subsea pipeline cutaway with an internal flow view; it does not depict a saved FAIP asset or measured operating condition."
              width="1536"
              height="1024"
              loading="lazy"
              decoding="async"
            />
            <figcaption>
              <span>Conceptual pipeline illustration</span>
              <span>Not specific to an asset or measured operating view</span>
            </figcaption>
          </figure>
          <div className="landing-challenge-notes">
            <article>
              <h3>Hydrate formation</h3>
              <p>
                Gas and water can form solid hydrates under suitable pressure and temperature
                conditions.
              </p>
            </article>
            <article>
              <h3>Shutdown & restart</h3>
              <p>
                Cooling and transient operating conditions change the context engineers need to
                review.
              </p>
            </article>
          </div>
        </div>
      </div>
    </section>
  );
}

export function PlatformSection() {
  return (
    <section id="platform" className="landing-chapter landing-platform">
      <FlowRibbon className="chapter-ribbon chapter-ribbon-platform" />
      <div className="landing-width">
        <p className="landing-eyebrow">02 / From infrastructure to information</p>
        <div className="landing-platform-layout">
          <h2>
            Bring the context
            <br />
            <em>into focus.</em>
          </h2>
          <div>
            <p className="landing-large-copy">
              Engineering decisions begin with a shared understanding.
            </p>
            <p>
              FAIP is building a structured digital workspace around pipeline flow assurance. The
              working foundation gives your team verified accounts, organisation workspaces and
              controlled access.
            </p>
            <a href="#platform-preview" className="landing-text-link">
              See the current workspace <ArrowRight aria-hidden="true" />
            </a>
          </div>
        </div>
        <div className="landing-context-line" aria-label="Product direction">
          <span>Physical infrastructure</span>
          <i aria-hidden="true" />
          <span>Engineering context</span>
          <i aria-hidden="true" />
          <span>Shared workspace</span>
        </div>
      </div>
    </section>
  );
}

const steps = [
  {
    title: "Create your account.",
    status: "Available now",
    copy: "Register and verify your email through a secure link. Your own account is the starting point.",
  },
  {
    title: "Establish your workspace.",
    status: "Available now",
    copy: "Create an organisation, invite colleagues and assign roles. Switch between the organisations you belong to.",
  },
  {
    title: "Connect assets and scenarios.",
    status: "Planned workflow",
    copy: "Bring pipeline records, operating inputs and scenario context into a consistent engineering workflow.",
  },
  {
    title: "Review the engineering picture.",
    status: "Planned workflow",
    copy: "Build toward assessment history and reporting. Prediction access requires completion of engineering validation.",
  },
];
export function HowItWorksSection() {
  return (
    <section id="how-it-works" className="landing-chapter landing-walkthrough">
      <FlowRibbon className="chapter-ribbon chapter-ribbon-walkthrough" />
      <div className="landing-width landing-walkthrough-layout">
        <div className="landing-section-heading">
          <p className="landing-eyebrow">04 / A deliberate progression</p>
          <h2>
            Start with people.
            <br />
            <em>Build the context.</em>
          </h2>
          <p>A clear path from your first account to the engineering workspace being developed.</p>
        </div>
        <ol className="landing-steps">
          {steps.map((step, index) => (
            <li key={step.title}>
              <span className="landing-step-number">0{index + 1}</span>
              <div>
                <span className="landing-step-status">{step.status}</span>
                <h3>{step.title}</h3>
                <p>{step.copy}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

export function SolutionsSection() {
  return (
    <section id="solutions" className="landing-chapter landing-audience">
      <div className="landing-width">
        <p className="landing-eyebrow">05 / Built around the engineering team</p>
        <h2>
          Different disciplines.
          <br />
          <em>One operating context.</em>
        </h2>
        <div className="landing-audience-layout">
          <p>For the professionals who bring technical judgement to complex pipeline systems.</p>
          <ul>
            <li>
              <span>Flow assurance engineers</span>
              <small>Operating conditions & risk context</small>
            </li>
            <li>
              <span>Pipeline & subsea engineers</span>
              <small>Infrastructure & system understanding</small>
            </li>
            <li>
              <span>Engineering consultancies</span>
              <small>Project organisation & collaboration</small>
            </li>
            <li>
              <span>Operators & technical teams</span>
              <small>Shared information & responsible access</small>
            </li>
          </ul>
        </div>
      </div>
    </section>
  );
}

export function PreviewSection() {
  return (
    <section id="platform-preview" className="landing-chapter landing-product">
      <div className="landing-width">
        <div className="landing-product-heading">
          <div>
            <p className="landing-eyebrow">06 / Inside the platform</p>
            <h2>
              A workspace you
              <br />
              <em>can enter today.</em>
            </h2>
          </div>
          <p>
            Account and organisation information, drawn from the working application. This capture
            uses a local demonstration organisation.
          </p>
        </div>
        <figure className="landing-product-figure chapter-elevated-preview">
          <div className="landing-product-frame">
            <div className="landing-product-frame-heading">
              <span>
                <i />
                <i />
                <i />
              </span>
              <span>FAIP / Organisation workspace</span>
              <span>Local demo</span>
            </div>
            <img
              src="/landing/workspace-demo.png"
              width="1600"
              height="1000"
              loading="lazy"
              decoding="async"
              alt="Actual FAIP application showing a demonstration organisation, its workspace navigation and signed-in account"
            />
          </div>
          <figcaption>
            <span>Actual application · Demonstration organisation</span>
            <Link to="/signup">
              Create your own workspace <ArrowUpRight aria-hidden="true" />
            </Link>
          </figcaption>
        </figure>
      </div>
    </section>
  );
}

export function PricingSection() {
  return (
    <section id="access" className="landing-chapter landing-access">
      <div className="landing-width landing-access-layout">
        <p className="landing-eyebrow">07 / Access the platform</p>
        <div>
          <h2>
            Begin with
            <br />
            <em>a shared workspace.</em>
          </h2>
          <p>
            Create a verified account and establish your organisation. Explore the account,
            workspace and team foundation available today.
          </p>
          <p className="landing-access-note">
            Paid checkout is currently unavailable. Engineering workflows are being developed, with
            prediction access subject to engineering validation.
          </p>
          <Link to="/signup" className="landing-action landing-action-primary">
            Create an account <ArrowUpRight aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}

export function FinalCtaSection() {
  return (
    <section className="landing-final" aria-labelledby="final-title">
      <FlowRibbon className="chapter-ribbon chapter-ribbon-finale" />
      <div className="landing-width">
        <p className="landing-eyebrow">A clearer point of view</p>
        <h2 id="final-title">
          Every engineering journey
          <br />
          starts with <em>understanding.</em>
        </h2>
        <div className="landing-actions">
          <Link to="/signup" className="landing-action landing-action-primary">
            Start your workspace <ArrowUpRight aria-hidden="true" />
          </Link>
          <Link to="/login" className="landing-action landing-action-text">
            Already have an account? Sign in <ArrowRight aria-hidden="true" />
          </Link>
        </div>
        <p className="landing-final-note">FAIP / Flow Assurance Intelligence Platform</p>
      </div>
    </section>
  );
}
