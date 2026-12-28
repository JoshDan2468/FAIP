import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, LockKeyhole, Menu, UsersRound, Waves, X } from "lucide-react";
import { LogoLink } from "@/components/brand/Logo";
import { HeroVideo } from "@/components/landing/HeroVideo";
import { underwaterMedia } from "@/components/landing/underwater-media";
import "@/components/landing/landing-refresh.css";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "FAIP | Flow assurance for pipeline teams" },
      {
        name: "description",
        content:
          "Organise pipeline projects, teams and engineering context in one secure workspace.",
      },
    ],
  }),
  component: LandingPage,
});

function LandingPage() {
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <div className="faip-site">
      <a className="site-skip" href="#main-content">
        Skip to content
      </a>
      <header className="site-header">
        <div className="site-header-inner">
          <LogoLink tone="light" size="sm" showSubtitle={false} />
          <nav className="site-desktop-nav" aria-label="Main navigation">
            <a href="#overview">Overview</a>
            <a href="#workspace">Workspace</a>
            <a href="#capabilities">Capabilities</a>
          </nav>
          <div className="site-account-links">
            <Link to="/login">Sign in</Link>
            <Link to="/signup" className="site-button site-button-small">
              Sign up <ArrowRight aria-hidden="true" />
            </Link>
          </div>
          <button
            className="site-menu-toggle"
            type="button"
            aria-label={menuOpen ? "Close navigation" : "Open navigation"}
            aria-expanded={menuOpen}
            aria-controls="site-mobile-nav"
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
          </button>
        </div>
        {menuOpen && (
          <nav className="site-mobile-nav" id="site-mobile-nav" aria-label="Mobile navigation">
            <a href="#overview" onClick={() => setMenuOpen(false)}>
              Overview
            </a>
            <a href="#workspace" onClick={() => setMenuOpen(false)}>
              Workspace
            </a>
            <a href="#capabilities" onClick={() => setMenuOpen(false)}>
              Capabilities
            </a>
            <Link to="/login" onClick={() => setMenuOpen(false)}>
              Sign in
            </Link>
            <Link to="/signup" onClick={() => setMenuOpen(false)}>
              Create account <ArrowRight aria-hidden="true" />
            </Link>
          </nav>
        )}
      </header>

      <main id="main-content">
        <section className="site-hero" id="overview">
          <HeroVideo sources={underwaterMedia} showStatus={false} showControls={false} />
          <div className="site-hero-shade" aria-hidden="true" />
          <div className="site-hero-copy">
            <h1>
              <span>Flow assurance for</span>
              <em>subsea pipelines.</em>
            </h1>
            <p className="site-lead">
              Bring your project team, pipeline records and engineering context into one secure
              workspace.
            </p>
            <div className="site-hero-actions">
              <Link to="/signup" className="site-button">
                Create an account <ArrowRight aria-hidden="true" />
              </Link>
              <a className="site-button site-button-quiet" href="#workspace">
                Explore FAIP
              </a>
            </div>
            <p className="site-beta-note">
              <LockKeyhole size={15} aria-hidden="true" /> Restricted beta. Predictive assessments
              are not available for operational use.
            </p>
          </div>
          <figure className="site-hero-product">
            <img
              src="/landing/workspace-demo.png"
              alt="FAIP demonstration workspace showing its organisation and project navigation"
              width="1600"
              height="1000"
              fetchPriority="high"
            />
            <span className="site-float-card site-float-team">
              <UsersRound aria-hidden="true" />
              <span>
                Team access<small>Organisation workspaces</small>
              </span>
            </span>
            <span className="site-float-card site-float-project">
              <Waves aria-hidden="true" />
              <span>
                Project records<small>Pipeline context</small>
              </span>
            </span>
          </figure>
        </section>

        <section className="site-workspace" id="workspace">
          <div className="site-section-heading">
            <h2>Keep project work in view.</h2>
            <p>Start with the shared workspace your engineering team can use today.</p>
          </div>
          <div className="site-workspace-grid">
            <p className="site-workspace-intro">
              Set up an organisation, invite colleagues and organise pipeline project information in
              a single place.
            </p>
            <ul>
              <li>
                <UsersRound aria-hidden="true" />
                <span>
                  <strong>Team access</strong>
                  <small>Invite colleagues and manage their workspace roles.</small>
                </span>
              </li>
              <li>
                <Waves aria-hidden="true" />
                <span>
                  <strong>Pipeline context</strong>
                  <small>Organise project and asset records for your team.</small>
                </span>
              </li>
              <li>
                <LockKeyhole aria-hidden="true" />
                <span>
                  <strong>Controlled workspaces</strong>
                  <small>Organisation access is managed by membership and role.</small>
                </span>
              </li>
            </ul>
          </div>
        </section>

        <section className="site-capabilities" id="capabilities">
          <div className="site-section-heading">
            <h2>Built around your engineering work.</h2>
            <p>
              Workspace and team setup are available now. Hydrate assessment and scenario workflows
              remain under engineering validation.
            </p>
          </div>
          <figure className="site-capability-image">
            <img
              src="/landing/flow-assurance-pipeline.jpg"
              alt="Illustrative subsea pipeline scene. It does not represent a saved FAIP asset or measured operating condition."
              width="1536"
              height="1024"
              fetchPriority="low"
            />
          </figure>
          <div className="site-capability-cards">
            <article className="site-capability-card site-card-cyan">
              <UsersRound aria-hidden="true" />
              <h3>Organise teams</h3>
              <p>Invite colleagues and manage workspace access by role.</p>
            </article>
            <article className="site-capability-card site-card-blue">
              <Waves aria-hidden="true" />
              <h3>Keep project context</h3>
              <p>Organise pipeline assets and project information in one place.</p>
            </article>
            <article className="site-capability-card site-card-violet">
              <LockKeyhole aria-hidden="true" />
              <h3>Control access</h3>
              <p>Separate organisation workspaces with clear membership.</p>
            </article>
          </div>
        </section>

        <section className="site-cta">
          <div>
            <h2>Set up your engineering workspace.</h2>
            <p className="site-beta-label">
              Project and team setup is available. Engineering assessments remain under validation.
            </p>
          </div>
          <Link to="/signup" className="site-button">
            Create an account <ArrowRight aria-hidden="true" />
          </Link>
        </section>
      </main>

      <footer className="site-footer">
        <LogoLink tone="dark" size="sm" showSubtitle={false} />
        <nav aria-label="Footer navigation">
          <Link to="/login">Sign in</Link>
          <Link to="/signup">Create account</Link>
        </nav>
      </footer>
    </div>
  );
}
