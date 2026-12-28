import { CheckCircle2, Minus, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { FaipPlanChoice } from "@faip/contracts";

/** Prototype rule from the project brief: Professional Team requires at least 2 seats. */
export const MIN_TEAM_SEATS = 2;
export const MAX_TEAM_SEATS = 50;

export function clampSeats(n: number): number {
  if (!Number.isFinite(n)) return MIN_TEAM_SEATS;
  return Math.min(MAX_TEAM_SEATS, Math.max(MIN_TEAM_SEATS, Math.round(n)));
}

export type PlanName = FaipPlanChoice["plan"];
export type Billing = FaipPlanChoice["billing"];

const PLAN_CARDS: {
  name: PlanName;
  tagline: string;
  price: Record<Billing, string>;
  per?: string;
  features: string[];
  ctaNote?: string;
  featured?: boolean;
}[] = [
  {
    name: "Free",
    tagline: "Get oriented with the platform.",
    price: { monthly: "$0", annual: "$0" },
    per: "forever",
    features: [
      "Limited platform demonstrations",
      "Sample assessments with demo data",
      "Introductory features",
    ],
  },
  {
    name: "Professional Team",
    tagline: "For engineering teams running live assessments.",
    price: { monthly: "$XX", annual: "$XX" },
    per: "per seat / month · illustrative",
    features: [
      "Engineering assessments",
      "Saved assessment history",
      "Technical reports",
      "Team workspace",
    ],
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
    ],
    ctaNote: "Our team will contact you to scope the rollout.",
  },
];

export function PlanSelector({
  value,
  onChange,
  className,
}: {
  value: FaipPlanChoice;
  onChange: (next: FaipPlanChoice) => void;
  className?: string;
}) {
  const showSeatSelector = value.plan === "Professional Team";

  return (
    <div className={className}>
      <div className="flex justify-center">
        <div className="inline-flex items-center rounded-full border border-border bg-surface-alt p-1">
          {(["monthly", "annual"] as Billing[]).map((b) => (
            <button
              key={b}
              type="button"
              onClick={() => onChange({ ...value, billing: b })}
              className={cn(
                "rounded-full px-5 py-1.5 text-sm font-medium capitalize transition-colors",
                value.billing === b
                  ? "bg-navy text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {b}
              {b === "annual" && (
                <span className="ml-2 text-xs text-teal-strong">2 months free</span>
              )}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-8 grid gap-4 lg:grid-cols-3">
        {PLAN_CARDS.map((card) => {
          const selected = value.plan === card.name;
          return (
            <button
              key={card.name}
              type="button"
              onClick={() => onChange({ ...value, plan: card.name })}
              aria-pressed={selected}
              className={cn(
                "relative flex flex-col rounded-xl border p-6 text-left transition-all",
                selected
                  ? "border-teal bg-teal-soft/50 ring-2 ring-teal/40"
                  : "border-border bg-background hover:border-teal/50",
              )}
            >
              {card.featured && (
                <Badge className="absolute -top-2.5 left-6 bg-teal text-navy-deep">
                  Most popular
                </Badge>
              )}
              <div className="flex items-center justify-between">
                <h3 className="font-semibold tracking-tight text-foreground">{card.name}</h3>
                <span
                  className={cn(
                    "flex h-5 w-5 items-center justify-center rounded-full border transition-colors",
                    selected ? "border-teal bg-teal" : "border-input",
                  )}
                  aria-hidden="true"
                >
                  {selected && <CheckCircle2 className="h-3.5 w-3.5 text-background" />}
                </span>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">{card.tagline}</p>
              <div className="mt-4 flex items-baseline gap-1.5">
                <span className="font-mono text-2xl font-medium tracking-tight text-foreground">
                  {card.price[value.billing]}
                </span>
                {card.per && <span className="text-[11px] text-muted-foreground">{card.per}</span>}
              </div>
              <ul className="mt-4 flex-1 space-y-2">
                {card.features.map((f) => (
                  <li key={f} className="flex items-start gap-2 text-xs text-foreground/85">
                    <CheckCircle2
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-strong"
                      strokeWidth={1.8}
                    />
                    {f}
                  </li>
                ))}
              </ul>
            </button>
          );
        })}
      </div>

      {showSeatSelector && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-surface-alt px-5 py-4">
          <div>
            <p className="text-sm font-medium text-foreground">Seats</p>
            <p className="text-xs text-muted-foreground">
              Minimum {MIN_TEAM_SEATS} seats for Professional Team · $XX × {value.seats} seats /
              month (illustrative)
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Remove a seat"
              onClick={() => onChange({ ...value, seats: clampSeats(value.seats - 1) })}
              disabled={value.seats <= MIN_TEAM_SEATS}
            >
              <Minus className="h-4 w-4" />
            </Button>
            <span className="w-10 text-center font-mono text-sm text-foreground" aria-live="polite">
              {value.seats}
            </span>
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label="Add a seat"
              onClick={() => onChange({ ...value, seats: clampSeats(value.seats + 1) })}
              disabled={value.seats >= MAX_TEAM_SEATS}
            >
              <Plus className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {value.plan === "Enterprise" && (
        <p className="mt-6 rounded-xl border border-teal/30 bg-teal-soft/50 px-5 py-4 text-xs text-foreground/80">
          Enterprise is scoped with our team during onboarding: pricing is confirmed per
          organisation.
        </p>
      )}

      <p className="mt-4 text-center text-[11px] text-muted-foreground">
        Illustrative placeholder pricing: this prototype does not process payments.
      </p>
    </div>
  );
}

export const DEFAULT_PLAN_CHOICE: FaipPlanChoice = {
  plan: "Professional Team",
  billing: "monthly",
  seats: MIN_TEAM_SEATS,
};
