import { Link } from "@tanstack/react-router";
import { ArrowDown, ArrowUpRight } from "lucide-react";
import { HeroVideo, type HeroVideoSources } from "./HeroVideo";

export function Hero({ media }: { media?: HeroVideoSources }) {
  return (
    <section className="landing-hero hero-cinema" aria-labelledby="landing-title">
      <div className="landing-hero-copy landing-width">
        <p className="landing-eyebrow">
          <span aria-hidden="true" /> Flow assurance intelligence
        </p>
        <h1 id="landing-title">
          <span>Understand the flow.</span> <em>Anticipate the risk.</em>
        </h1>
        <p className="landing-hero-description">
          A shared engineering workspace for pipeline teams. Bring your people, asset context and
          flow assurance decisions together.
        </p>
        <div className="landing-actions">
          <Link to="/signup" className="landing-action landing-action-primary">
            Create your account <ArrowUpRight aria-hidden="true" />
          </Link>
          <Link to="/login" className="landing-action landing-action-text">
            Sign in <ArrowUpRight aria-hidden="true" />
          </Link>
        </div>
      </div>
      <div className="landing-hero-caption landing-width">
        <a href="#industrial-gallery" className="landing-discover">
          <ArrowDown aria-hidden="true" /> Explore the systems
        </a>
        <span className="hero-scene-label">Subsea pipeline · Background scene</span>
      </div>
      <HeroVideo {...(media ? { sources: media } : {})} />
      <div className="hero-cinema-light" aria-hidden="true" />
    </section>
  );
}
