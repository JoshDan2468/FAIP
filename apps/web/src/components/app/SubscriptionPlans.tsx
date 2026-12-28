import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Check, LockKeyhole, Network, Users } from "lucide-react";
import type { BillingPlan } from "@faip/contracts";
import { Button } from "@/components/ui/button";

type PlanAudience = "individual" | "team";

const featureNames: Record<BillingPlan["entitlements"][number]["feature"], string> = {
  "workspace.read": "Workspace access",
  "assessments.write": "Assessment preparation",
  "predictions.execute": "Prediction execution",
};

function planTerms(plan: BillingPlan) {
  switch (plan.commercialTerms) {
    case "no_payment_required":
      return {
        headline: "No payment required",
        detail:
          "Platform access follows the configured workspace entitlements and engineering safeguards.",
        action: "Open workspaces",
      };
    case "negotiated":
      return {
        headline: "Commercial terms negotiated separately",
        detail: "Contact your organisation owner to discuss this plan and its commercial terms.",
        action: "Review workspaces",
      };
    case "not_configured":
      return {
        headline: "Pricing has not been configured",
        detail:
          "Paid activation is unavailable. Saving a paid plan in workspace settings records a pending configuration only.",
        action: "Review workspaces",
      };
  }
}

function PlanCard({ plan, featured = false }: { plan: BillingPlan; featured?: boolean }) {
  const terms = planTerms(plan);
  const iconRows = plan.entitlements;

  return (
    <article
      className={`flex min-h-[500px] flex-col overflow-hidden rounded-[22px] border bg-[#10283a] shadow-[0_18px_44px_rgb(3_14_24_/_22%)] ${
        featured
          ? "border-teal/70 bg-[linear-gradient(150deg,#173b52_0%,#10283a_46%,#0d2435_100%)]"
          : "border-white/10"
      }`}
    >
      <div className="flex flex-1 flex-col p-6 sm:p-7">
        <div className="mb-6 flex min-h-16 items-start justify-between gap-3">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-white/15 bg-white/[0.06] text-teal shadow-[inset_0_1px_1px_rgb(255_255_255_/_14%)]">
            {plan.code === "free" ? (
              <Network className="h-8 w-8" strokeWidth={1.35} aria-hidden="true" />
            ) : (
              <Users className="h-8 w-8" strokeWidth={1.35} aria-hidden="true" />
            )}
          </span>
          {featured && (
            <span className="rounded-full border border-teal/25 bg-teal/10 px-3 py-1 text-xs font-medium text-teal">
              Team workspace
            </span>
          )}
        </div>

        <h2 className="text-[25px] font-semibold tracking-tight text-white">{plan.name}</h2>
        <p className="mt-1.5 min-h-10 text-sm leading-5 text-slate-300">
          {plan.code === "free"
            ? "Individual workspace access"
            : plan.code === "professional_team"
              ? "Shared engineering workspace"
              : "Organisation access at scale"}
        </p>

        <p className="mt-5 min-h-10 text-[18px] font-medium leading-6 text-white">
          {terms.headline}
        </p>
        <p className="mt-1 text-xs text-slate-400">
          {plan.maximumSeats === 1
            ? "1 seat"
            : `${plan.minimumSeats} seats minimum${plan.maximumSeats ? ` · up to ${plan.maximumSeats}` : ""}`}
        </p>

        <Button
          asChild
          variant={featured ? "teal" : "outline-light"}
          className="mt-6 w-full rounded-xl"
        >
          <Link to="/app">{terms.action}</Link>
        </Button>
        <p className="mt-2 min-h-8 text-center text-xs leading-4 text-slate-400">
          {plan.code === "free"
            ? "Engineering access remains subject to validation gates"
            : "No checkout or payment is available"}
        </p>
      </div>

      <div className="border-t border-white/10 px-6 py-5 sm:px-7">
        <p className="mb-3 text-sm font-medium text-slate-200">
          {plan.code === "free" ? "Included access" : "Plan access"}
        </p>
        <ul className="space-y-2.5">
          {iconRows.length ? (
            iconRows.map((entitlement) => (
              <li key={entitlement.feature} className="flex items-start gap-2.5 text-sm">
                {entitlement.enabled ? (
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-teal" aria-hidden="true" />
                ) : (
                  <LockKeyhole
                    className="mt-0.5 h-4 w-4 shrink-0 text-slate-500"
                    aria-hidden="true"
                  />
                )}
                <span className={entitlement.enabled ? "text-slate-200" : "text-slate-400"}>
                  {featureNames[entitlement.feature]}
                  {!entitlement.enabled && " · unavailable"}
                  {entitlement.enabled &&
                    entitlement.monthlyLimit !== null &&
                    ` · ${entitlement.monthlyLimit} per month`}
                </span>
              </li>
            ))
          ) : (
            <li className="text-sm leading-6 text-slate-300">{terms.detail}</li>
          )}
        </ul>
        {iconRows.length > 0 && (
          <p className="mt-4 text-xs leading-5 text-slate-400">{terms.detail}</p>
        )}
        <p className="mt-4 text-[11px] text-slate-500">Plan version {plan.version}</p>
      </div>
    </article>
  );
}

export function SubscriptionPlans({ plans }: { plans: BillingPlan[] }) {
  const [audience, setAudience] = useState<PlanAudience>("individual");
  const visiblePlans = plans.filter((plan) =>
    audience === "individual" ? plan.code === "free" : plan.code !== "free",
  );

  return (
    <section aria-labelledby="plans-heading" className="text-white">
      <div className="mx-auto max-w-3xl text-center">
        <h1
          id="plans-heading"
          className="font-heading text-3xl font-semibold tracking-tight sm:text-4xl"
        >
          Plans that grow with your workspace
        </h1>
        <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-slate-300 sm:text-base">
          Compare the access configured for individual and organisation workspaces.
        </p>
        <div
          className="mx-auto mt-6 inline-flex rounded-xl border border-white/10 bg-[#081c2b] p-1 shadow-[inset_0_2px_4px_rgb(0_0_0_/_25%)]"
          aria-label="Workspace type"
        >
          {(
            [
              ["individual", "Individual"],
              ["team", "Team and Enterprise"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={audience === value}
              onClick={() => setAudience(value)}
              className={`min-h-11 rounded-[10px] px-4 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal focus-visible:ring-offset-2 focus-visible:ring-offset-[#081c2b] sm:px-5 ${
                audience === value
                  ? "bg-[#1d4660] text-white shadow-[inset_0_1px_1px_rgb(255_255_255_/_14%)]"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {plans.length === 0 ? (
        <p
          role="status"
          className="mx-auto mt-10 max-w-xl rounded-2xl border border-dashed border-white/20 p-8 text-center text-sm text-slate-300"
        >
          No published plans are available. Please try again later.
        </p>
      ) : (
        <div
          id="plan-options"
          className={`mx-auto mt-8 grid max-w-[1320px] items-stretch gap-5 ${
            visiblePlans.length === 1 ? "max-w-md grid-cols-1" : "grid-cols-1 md:grid-cols-2"
          }`}
          aria-label={audience === "individual" ? "Individual plans" : "Team and enterprise plans"}
        >
          {visiblePlans.map((plan, index) => (
            <PlanCard key={plan.id} plan={plan} featured={audience === "team" && index === 0} />
          ))}
        </div>
      )}

      <p className="mx-auto mt-7 flex max-w-4xl items-start justify-center gap-2 text-center text-xs leading-5 text-slate-400 sm:text-sm">
        <LockKeyhole className="mt-0.5 h-4 w-4 shrink-0 text-teal" aria-hidden="true" />
        No payment is processed here. A plan selection does not unlock predictions; execution
        remains subject to server-side entitlements and model validation.
      </p>
    </section>
  );
}
