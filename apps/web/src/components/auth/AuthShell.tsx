import type { ReactNode } from "react";
import { LogoLink } from "@/components/brand/Logo";
import { HeroVideo } from "@/components/landing/HeroVideo";
import { underwaterMedia } from "@/components/landing/underwater-media";
import "./auth-shell.css";

export function AuthShell({
  children,
  footer,
  wide = false,
}: {
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  return (
    <div className="auth-shell">
      <main className="auth-stage">
        <div className={wide ? "auth-frame auth-frame-wide" : "auth-frame"}>
          <aside className="auth-story" aria-label="About FAIP">
            <header className="auth-header">
              <LogoLink size="md" showSubtitle={false} />
            </header>
            <div className="auth-story-copy">
              <p className="auth-story-kicker">Subsea engineering</p>
              <p className="auth-story-title">Flow assurance for subsea pipelines</p>
              <p className="auth-story-description">
                Organise engineering projects and pipeline assets in one secure workspace.
              </p>
            </div>
          </aside>
          <div className="auth-panel">
            <div className="auth-panel-content">
              {children}
              {footer && <div className="auth-footer">{footer}</div>}
            </div>
          </div>
        </div>
      </main>
      <HeroVideo sources={underwaterMedia} showStatus={false} />
    </div>
  );
}
