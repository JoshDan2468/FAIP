import heroPoster from "@/assets/hero-poster.jpg";
import heroVideoAsset from "@/assets/hero-underwater.mp4.asset.json";
import { Link } from "@tanstack/react-router";
import { ArrowRight, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * Hero media: cinematic underwater pipeline clip looping behind the hero copy.
 * The poster frame is the reduced-motion / preload fallback.
 */
const HERO_VIDEO_SRC = heroVideoAsset.url;

export function Hero() {
  return (
    <section className="relative isolate flex min-h-svh flex-col overflow-hidden bg-navy-deep">
      {/* Media layer */}
      <div className="absolute inset-0 -z-10">
        {HERO_VIDEO_SRC ? (
          <video
            className="h-full w-full object-cover"
            src={HERO_VIDEO_SRC}
            poster={heroPoster}
            autoPlay
            muted
            loop
            playsInline
            aria-hidden="true"
          />
        ) : (
          <img
            src={heroPoster}
            alt=""
            aria-hidden="true"
            className="animate-hero-drift h-full w-full object-cover"
          />
        )}
        {/* Readability overlays */}
        <div className="absolute inset-0 bg-gradient-to-r from-navy-deep/90 via-navy-deep/60 to-navy-deep/25" />
        <div className="absolute inset-x-0 bottom-0 h-48 bg-gradient-to-t from-navy-deep to-transparent" />
        <div className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-navy-deep/80 to-transparent" />
      </div>

      {/* Content */}
      <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col justify-center px-4 pb-28 pt-36 sm:px-6 lg:px-8">
        <div className="max-w-3xl">
          <p className="animate-fade-up inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.22em] text-teal">
            <span className="inline-block h-px w-8 bg-teal" aria-hidden="true" />
            Next-Generation Flow Assurance Intelligence
          </p>
          <h1 className="animate-fade-up delay-100 mt-5 text-balance text-4xl font-semibold leading-[1.08] tracking-tight text-primary-foreground sm:text-5xl lg:text-6xl">
            Predict the Risk.
            <br />
            Protect the Flow.
          </h1>
          <p className="animate-fade-up delay-200 mt-6 max-w-xl text-pretty text-lg leading-relaxed text-primary-foreground/75">
            An intelligent engineering platform designed to support pipeline risk assessments,
            operating scenario analysis, and informed flow assurance decisions.
          </p>
          <div className="animate-fade-up delay-300 mt-9 flex flex-wrap items-center gap-4">
            <Button asChild size="lg" variant="teal" className="group">
              <Link to="/app">
                Explore Platform
                <ArrowRight className="ml-2 h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline-light">
              <Link to="/signup">Get Started</Link>
            </Button>
          </div>
          <p className="animate-fade-up delay-300 mt-8 font-mono text-[11px] uppercase tracking-widest text-primary-foreground/45">
            Prototype build · Demonstration data · Engineering review required before operational
            use
          </p>
        </div>
      </div>

      {/* Scroll hint */}
      <a
        href="#challenge"
        className="absolute bottom-8 left-1/2 -translate-x-1/2 text-primary-foreground/50 transition-colors hover:text-primary-foreground/80"
        aria-label="Scroll to content"
      >
        <ChevronDown className="h-6 w-6 animate-bounce" />
      </a>
    </section>
  );
}
