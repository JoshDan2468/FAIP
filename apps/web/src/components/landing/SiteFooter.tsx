import { Link } from "@tanstack/react-router";
import { LogoLink } from "@/components/brand/Logo";

export function SiteFooter() {
  return (
    <footer className="landing-footer landing-width">
      <div className="landing-footer-top">
        <div className="landing-brand">
          <LogoLink tone="light" size="sm" />
        </div>
        <p>
          Engineering context.
          <br />A shared point of view.
        </p>
        <nav aria-label="Footer">
          <a href="#industrial-gallery">The systems</a>
          <a href="#how-it-works">The workflow</a>
          <a href="#platform-preview">Workspace</a>
          <Link to="/login">Sign in</Link>
          <Link to="/signup">Create account</Link>
        </nav>
      </div>
      <div className="landing-footer-base">
        <span>© {new Date().getFullYear()} FAIP</span>
        <span>Flow Assurance Intelligence Platform</span>
        <a href="#landing-title">Back to surface ↑</a>
      </div>
    </footer>
  );
}
