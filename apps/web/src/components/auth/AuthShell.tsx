import type { ReactNode } from "react";
import { Droplets, FileText, Layers } from "lucide-react";
import { LogoLink } from "@/components/brand/Logo";
import { HeroVideo } from "@/components/landing/HeroVideo";
import { underwaterMedia } from "@/components/landing/underwater-media";
import "./auth-shell.css";

const stories = {
  signup: {
    title: "Flow assurance for subsea pipelines",
    description: "Assess hydrate risk, manage pipeline assets and prepare engineering reports.",
    cards: [
      { title: "Hydrate risk assessment", Icon: Droplets },
      { title: "Pipeline asset management", Icon: Layers },
      { title: "Engineering reports", Icon: FileText },
    ],
  },
  login: {
    title: "Flow assurance for subsea pipelines",
    description: "Sign in to assess hydrate risk, manage assets and review engineering reports.",
    cards: [
      { title: "Hydrate risk assessment", Icon: Droplets },
      { title: "Pipeline asset management", Icon: Layers },
      { title: "Engineering reports", Icon: FileText },
    ],
  },
  verify: {
    title: "Flow assurance for subsea pipelines",
    description: "Verify your email to continue with your engineering account.",
    cards: [
      { title: "Hydrate risk assessment", Icon: Droplets },
      { title: "Pipeline asset management", Icon: Layers },
      { title: "Engineering reports", Icon: FileText },
    ],
  },
} as const;

export function AuthShell({
  children,
  footer,
  wide = false,
  mode = "signup",
}: {
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  mode?: "signup" | "login" | "verify";
}) {
  const story = stories[mode];

  return (
    <div className="auth-shell">
      <HeroVideo sources={underwaterMedia} showStatus={false} showControls={false} />
      <main className="auth-stage">
        <div className={wide ? "auth-frame auth-frame-wide" : "auth-frame"}>
          <aside className={`auth-story auth-story-${mode}`} aria-label="About FAIP">
            <header className="auth-header">
              <LogoLink size="md" showSubtitle={false} />
            </header>
            <div className="auth-story-main">
              <h2 className="auth-story-title">{story.title}</h2>
              <p className="auth-story-description">{story.description}</p>
            </div>
            <ul className="auth-story-cards" aria-label="FAIP capabilities">
              {story.cards.map(({ title, Icon }) => (
                <li key={title}>
                  <Icon className="auth-story-card-icon" aria-hidden="true" />
                  <span className="auth-story-card-title">{title}</span>
                </li>
              ))}
            </ul>
          </aside>
          <section className="auth-panel" aria-label="Account access">
            <div className="auth-panel-content">
              {children}
              {footer && <div className="auth-footer">{footer}</div>}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
