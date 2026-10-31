import { useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  Droplets,
  Gauge,
  LineChart,
  Power,
  Snowflake,
  Timer,
  Waves,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { DashboardPreview } from "@/components/landing/DashboardPreview";
import { cn } from "@/lib/utils";

/* ------------------------------------------------------------------ */
/* Section 1 — The Challenge                                           */
/* ------------------------------------------------------------------ */

const CHALLENGES: { icon: LucideIcon; title: string; body: string }[] = [
  {
    icon: Snowflake,
    title: "Hydrate formation",
    body: "Gas, water and pressure meet at the worst possible moment. Hydrates can plug subsea lines with little warning, driving unplanned shutdowns and costly intervention campaigns.",
  },
  {
    icon: Power,
    title: "Shutdown & restart conditions",
    body: "Long cool-downs, restart transients and depressed inlet temperatures push pipelines outside their normal operating envelope precisely when margins are hardest to judge.",
  },
  {
    icon: Waves,
    title: "Subsea flow assurance",
    body: "Deepwater environments combine low seawater temperatures, long tiebacks and multi-phase streams — a complex space where small misjudgements carry operational consequences.",
  },
];

export function ChallengeSection() {
  return (
    <section id="challenge" className="scroll-mt-20 bg-surface-alt">
      <div className="mx-auto max-w-7xl px-4 py-24 sm:px-6 lg:px-8">
        <div className="max-w-3xl">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-teal-strong">
            The Challenge
          </p>
          <h2 className="mt-4 text-balance text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            Complex Pipeline Conditions Demand Better Insight.
          </h2>
          <p className="mt-5 text-pretty text-lg leading-relaxed text-muted-foreground">
            Flow assurance decisions are made under time pressure, with incomplete visibility of how
            temperature, pressure, chemistry and downtime interact along the line. FAIP is built to
            give engineers structured, transparent support in that space.
          </p>
        </div>

        <div className="mt-14 grid gap-px overflow-hidden rounded-xl border border-border bg-border lg:grid-cols-3">
          {CHALLENGES.map((c) => (
            <div
              key={c.title}
              className="group bg-background p-8 transition-colors hover:bg-teal-soft/40"
            >
              <c.icon className="h-6 w-6 text-teal-strong" strokeWidth={1.8} />
              <h3 className="mt-5 text-lg font-semibold tracking-tight text-foreground">
                {c.title}
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{c.body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Section 2 — Introducing FAIP                                        */
/* ------------------------------------------------------------------ */

export function PlatformSection() {
  return (
    <section id="platform" className="scroll-mt-20 bg-background">
      <div className="mx-auto max-w-7xl px-4 py-24 sm:px-6 lg:px-8">
        <div className="grid items-center gap-16 lg:grid-cols-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-teal-strong">
              Introducing FAIP
            </p>
            <h2 className="mt-4 text-balance text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
              Engineering Intelligence for Critical Pipeline Decisions.
            </h2>
            <p className="mt-5 text-pretty text-lg leading-relaxed text-muted-foreground">
              FAIP is a predictive engineering assessment platform. Configure an assessment,
              evaluate operating conditions against hydrate formation risk, and produce structured
              engineering insights your team can review, compare and report on.
            </p>
            <ul className="mt-8 space-y-3.5">
              {[
                "Structured hydrate risk assessments with transparent inputs",
                "Scenario analysis across shutdown durations and operating conditions",
                "A single history of assessments across your pipeline assets",
              ].map((item) => (
                <li key={item} className="flex items-start gap-3 text-sm text-foreground">
                  <CheckCircle2
                    className="mt-0.5 h-4.5 w-4.5 shrink-0 text-teal"
                    strokeWidth={1.8}
                  />
                  {item}
                </li>
              ))}
            </ul>
            <div className="mt-9">
              <Button asChild variant="hero" className="group">
                <Link to="/app">
                  Explore Platform
                  <ArrowRight className="ml-2 h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </Link>
              </Button>
            </div>
          </div>

          <div className="lg:pl-6">
            <DashboardPreview />
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Section 3 — Platform Capabilities (editorial, non-uniform layout)   */
/* ------------------------------------------------------------------ */

const CAPABILITIES = [
  {
    icon: Snowflake,
    title: "Hydrate Risk Assessment",
    body: "Group technical inputs, structured operating scenarios and a consistent risk classification applied the same way, every time.",
  },
  {
    icon: Gauge,
    title: "Operating Scenario Analysis",
    body: "Compare shutdown durations, restart strategies and chemical injection assumptions side by side before committing to a decision.",
  },
  {
    icon: Droplets,
    title: "Pipeline Asset Management",
    body: "Maintain a clean register of pipeline assets — geometry, operating conditions, environment and project context — behind every assessment.",
  },
  {
    icon: LineChart,
    title: "Engineering Data Visualisation",
    body: "Operating envelopes, margins and comparative charts designed for readability under engineering scrutiny, not decoration.",
  },
  {
    icon: Timer,
    title: "Assessment History",
    body: "Every assessment is timestamped, versioned and retrievable, so reviews and audits trace back to the exact inputs used.",
  },
  {
    icon: CheckCircle2,
    title: "Technical Reporting",
    body: "Generate structured technical reports from saved assessments for internal review or client delivery.",
  },
];

export function CapabilitiesSection() {
  return (
    <section id="capabilities" className="scroll-mt-20 border-y border-border bg-surface-alt">
      <div className="mx-auto max-w-7xl px-4 py-24 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-teal-strong">
              Platform Capabilities
            </p>
            <h2 className="mt-4 text-balance text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
              Built Around the Workflow of Flow Assurance.
            </h2>
          </div>
          <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
            Each capability maps to a stage of the assessment lifecycle — from asset data and
            scenario definition to results, history and reporting.
          </p>
        </div>

        {/* Editorial layout: a large feature row plus an offset grid, not six identical cards. */}
        <div className="mt-14 grid gap-6 lg:grid-cols-12">
          {CAPABILITIES.slice(0, 2).map((c, i) => (
            <div
              key={c.title}
              className={cn(
                "group relative overflow-hidden rounded-xl border border-border bg-background p-8 transition-all hover:border-teal/50 hover:shadow-[0_8px_30px_-12px_oklch(0.27_0.038_235.2/0.25)]",
                i === 0 ? "lg:col-span-7" : "lg:col-span-5",
              )}
            >
              <c.icon className="h-7 w-7 text-teal-strong" strokeWidth={1.6} />
              <h3 className="mt-6 text-xl font-semibold tracking-tight text-foreground">
                {c.title}
              </h3>
              <p className="mt-3 max-w-md text-sm leading-relaxed text-muted-foreground">
                {c.body}
              </p>
              <div className="pointer-events-none absolute -bottom-10 -right-10 h-32 w-32 rounded-full bg-teal/5 transition-transform duration-500 group-hover:scale-125" />
            </div>
          ))}
          {CAPABILITIES.slice(2).map((c) => (
            <div
              key={c.title}
              className="group rounded-xl border border-border bg-background p-7 transition-all hover:border-teal/50 hover:shadow-[0_8px_30px_-12px_oklch(0.27_0.038_235.2/0.25)] lg:col-span-4"
            >
              <c.icon className="h-5.5 w-5.5 text-teal-strong" strokeWidth={1.8} />
              <h3 className="mt-4 font-semibold tracking-tight text-foreground">{c.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{c.body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Section 4 — How It Works                                            */
/* ------------------------------------------------------------------ */

const STAGES = [
  {
    n: "01",
    title: "Configure Your Assessment",
    body: "Select a pipeline asset and enter grouped operating conditions, fluid properties and the operational scenario you want to evaluate.",
  },
  {
    n: "02",
    title: "Analyse Operating Conditions",
    body: "The platform evaluates your inputs against hydrate formation risk indicators and presents the results in a consistent engineering format.",
  },
  {
    n: "03",
    title: "Review Engineering Insights",
    body: "Review the risk classification, observations and visualisations, compare scenarios, and save or report the assessment for wider review.",
  },
];

export function HowItWorksSection() {
  return (
    <section id="how-it-works" className="scroll-mt-20 bg-background">
      <div className="mx-auto max-w-7xl px-4 py-24 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-teal-strong">
            How It Works
          </p>
          <h2 className="mt-4 text-balance text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            Three Stages, One Consistent Method.
          </h2>
        </div>

        <div className="relative mt-16 grid gap-10 lg:grid-cols-3 lg:gap-8">
          {/* connecting line */}
          <div
            className="absolute left-0 right-0 top-7 hidden h-px bg-gradient-to-r from-transparent via-teal/40 to-transparent lg:block"
            aria-hidden="true"
          />
          {STAGES.map((s, i) => (
            <div key={s.n} className="relative">
              <div className="flex h-14 w-14 items-center justify-center rounded-full border border-teal/30 bg-teal-soft font-mono text-sm font-medium text-teal-strong">
                {s.n}
              </div>
              <h3 className="mt-6 text-lg font-semibold tracking-tight text-foreground">
                {s.title}
              </h3>
              <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted-foreground">
                {s.body}
              </p>
              {i < STAGES.length - 1 && (
                <ChevronRight className="mt-6 h-4 w-4 text-teal/60 lg:hidden" aria-hidden="true" />
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Section 5 — Designed for Engineering Professionals                  */
/* ------------------------------------------------------------------ */

const AUDIENCES = [
  {
    title: "Flow Assurance Engineers",
    body: "Assess hydrate risk across operating scenarios with a structured, repeatable method.",
  },
  {
    title: "Pipeline Engineers",
    body: "Keep geometry, conditions and environment for every asset ready behind each evaluation.",
  },
  {
    title: "Engineering Consultancies",
    body: "Standardise assessments across projects and deliver consistent technical reports to clients.",
  },
  {
    title: "Oil & Gas Operators",
    body: "Give operations and integrity teams a shared view of pipeline risk flags over time.",
  },
  {
    title: "Research Organisations",
    body: "Explore scenario behaviour and document findings with transparent, versioned inputs.",
  },
];

export function SolutionsSection() {
  return (
    <section id="solutions" className="scroll-mt-20 bg-navy text-primary-foreground">
      <div className="mx-auto max-w-7xl px-4 py-24 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-teal">
            Designed for Engineering Professionals
          </p>
          <h2 className="mt-4 text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
            One Platform, From Field Engineer to Enterprise.
          </h2>
          <p className="mt-5 text-pretty text-lg leading-relaxed text-primary-foreground/70">
            FAIP is being developed for the teams who own pipeline performance — individually, in
            project teams, and across organisations.
          </p>
        </div>

        <div className="mt-14 divide-y divide-white/10 border-y border-white/10">
          {AUDIENCES.map((a, i) => (
            <div
              key={a.title}
              className="group grid items-start gap-2 py-7 sm:grid-cols-[3rem_16rem_1fr] sm:items-center sm:gap-6"
            >
              <span className="font-mono text-xs text-primary-foreground/40">
                {String(i + 1).padStart(2, "0")}
              </span>
              <h3 className="font-semibold tracking-tight transition-colors group-hover:text-teal">
                {a.title}
              </h3>
              <p className="text-sm leading-relaxed text-primary-foreground/60">{a.body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Section 6 — Platform Preview                                        */
/* ------------------------------------------------------------------ */

export function PreviewSection() {
  return (
    <section id="platform-preview" className="scroll-mt-20 bg-surface-alt">
      <div className="mx-auto max-w-7xl px-4 py-24 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-teal-strong">
            Platform Preview
          </p>
          <h2 className="mt-4 text-balance text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            A Workspace Built for Technical Clarity.
          </h2>
          <p className="mt-5 text-pretty text-lg leading-relaxed text-muted-foreground">
            Compact indicators, precise tables and restrained colour coding — designed to be read by
            engineers, not admired from a distance.
          </p>
        </div>
        <div className="mx-auto mt-14 max-w-5xl">
          <DashboardPreview />
          <div className="mt-10 text-center">
            <Button asChild variant="hero" size="lg" className="group">
              <Link to="/app">
                Open the Demonstration Workspace
                <ArrowRight className="ml-2 h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </Link>
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Section 7 — Subscription Plans                                      */
/* ------------------------------------------------------------------ */

type Billing = "monthly" | "annual";

const PLANS: {
  name: string;
  tagline: string;
  price: Record<Billing, string>;
  per?: string;
  features: string[];
  cta: { label: string; to: string };
  featured?: boolean;
}[] = [
  {
    name: "Free",
    tagline: "Get oriented with the platform.",
    price: { monthly: "$0", annual: "$0" },
    per: "forever",
    features: [
      "Limited access to platform demonstrations",
      "Sample assessments with demonstration data",
      "Introductory features for evaluation",
    ],
    cta: { label: "Start Free", to: "/signup" },
  },
  {
    name: "Professional Team",
    tagline: "For engineering teams running live assessments.",
    price: { monthly: "$XX", annual: "$XX" },
    per: "per seat / month · illustrative",
    features: [
      "Engineering assessments (2 seats minimum)",
      "Saved assessment history",
      "Technical reports",
      "Team workspace",
      "Additional paid seats",
    ],
    cta: { label: "Choose Professional", to: "/signup" },
    featured: true,
  },
  {
    name: "Enterprise",
    tagline: "For organisations operating at scale.",
    price: { monthly: "Custom", annual: "Custom" },
    per: "scoped to your organisation",
    features: [
      "Advanced permissions",
      "Multiple engineering teams",
      "Custom integrations",
      "Enterprise support",
      "Organisation-level management",
    ],
    cta: { label: "Contact Us", to: "/register-company" },
  },
];

export function PricingSection() {
  const [billing, setBilling] = useState<Billing>("monthly");

  return (
    <section id="pricing" className="scroll-mt-20 bg-background">
      <div className="mx-auto max-w-7xl px-4 py-24 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-teal-strong">
            Subscription Plans
          </p>
          <h2 className="mt-4 text-balance text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            Plans That Grow With Your Team.
          </h2>
          <div className="mt-8 inline-flex items-center rounded-full border border-border bg-surface-alt p-1">
            {(["monthly", "annual"] as Billing[]).map((b) => (
              <button
                key={b}
                type="button"
                onClick={() => setBilling(b)}
                className={cn(
                  "rounded-full px-5 py-1.5 text-sm font-medium capitalize transition-colors",
                  billing === b
                    ? "bg-navy text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {b}
                {b === "annual" && <span className="ml-2 text-xs text-teal-strong">−2 months</span>}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-14 grid gap-6 lg:grid-cols-3">
          {PLANS.map((plan) => (
            <div
              key={plan.name}
              className={cn(
                "relative flex flex-col rounded-xl border p-8",
                plan.featured
                  ? "border-teal/50 bg-navy text-primary-foreground shadow-xl"
                  : "border-border bg-background",
              )}
            >
              {plan.featured && (
                <Badge className="absolute -top-3 left-8 bg-teal text-navy-deep">
                  Most popular
                </Badge>
              )}
              <h3 className="text-lg font-semibold tracking-tight">{plan.name}</h3>
              <p
                className={cn(
                  "mt-1.5 text-sm",
                  plan.featured ? "text-primary-foreground/65" : "text-muted-foreground",
                )}
              >
                {plan.tagline}
              </p>
              <div className="mt-7 flex items-baseline gap-2">
                <span className="font-mono text-4xl font-medium tracking-tight">
                  {plan.price[billing]}
                </span>
                {plan.per && (
                  <span
                    className={cn(
                      "text-xs",
                      plan.featured ? "text-primary-foreground/55" : "text-muted-foreground",
                    )}
                  >
                    {plan.per}
                  </span>
                )}
              </div>
              <ul className="mt-7 flex-1 space-y-3">
                {plan.features.map((f) => (
                  <li key={f} className="flex items-start gap-2.5 text-sm">
                    <CheckCircle2
                      className={cn(
                        "mt-0.5 h-4 w-4 shrink-0",
                        plan.featured ? "text-teal" : "text-teal-strong",
                      )}
                      strokeWidth={1.8}
                    />
                    <span
                      className={
                        plan.featured ? "text-primary-foreground/80" : "text-foreground/85"
                      }
                    >
                      {f}
                    </span>
                  </li>
                ))}
              </ul>
              <Button asChild className="mt-8" variant={plan.featured ? "teal" : "hero"}>
                <Link to={plan.cta.to}>{plan.cta.label}</Link>
              </Button>
            </div>
          ))}
        </div>

        <p className="mt-10 text-center text-xs text-muted-foreground">
          Pricing shown is illustrative placeholder pricing — final plans and prices are subject to
          confirmation. This prototype does not process payments.
        </p>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Section 8 — Final CTA                                               */
/* ------------------------------------------------------------------ */

export function FinalCtaSection() {
  return (
    <section className="relative overflow-hidden bg-slate-deep text-primary-foreground">
      <div
        className="grid-texture pointer-events-none absolute inset-0 opacity-[0.06]"
        aria-hidden="true"
      />
      <div className="relative mx-auto max-w-7xl px-4 py-24 text-center sm:px-6 lg:px-8">
        <h2 className="mx-auto max-w-2xl text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
          Bring Greater Clarity to Your Flow Assurance Assessments.
        </h2>
        <p className="mx-auto mt-5 max-w-xl text-pretty text-lg leading-relaxed text-primary-foreground/70">
          Create an account to explore the demonstration workspace, or review the capabilities
          first.
        </p>
        <div className="mt-9 flex flex-wrap justify-center gap-4">
          <Button asChild size="lg" variant="teal">
            <Link to="/signup">Create Account</Link>
          </Button>
          <Button asChild size="lg" variant="outline-light">
            <a href="#capabilities">Explore Capabilities</a>
          </Button>
        </div>
      </div>
    </section>
  );
}
