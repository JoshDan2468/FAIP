import { Check, LockKeyhole, Users } from "lucide-react";
import type { BillingPlan } from "@faip/contracts";

const descriptions = {
  free: "Individual evaluation in a single-member workspace.",
  professional_team: "A shared organisation with a minimum of two seats.",
  enterprise: "Organisation access with negotiated commercial terms.",
};
export function SubscriptionPlans({ plans }: { plans: BillingPlan[] }) {
  return (
    <section aria-labelledby="plans-heading">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-teal-strong">
        Plans & access
      </p>
      <h1 id="plans-heading" className="mt-2 text-3xl font-semibold tracking-tight text-navy">
        Choose the shape of your workspace
      </h1>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">
        Configure a plan from your organisation’s billing settings. Paid activation and checkout are
        unavailable; saving a paid plan records a pending configuration.
      </p>
      {plans.length === 0 ? (
        <p className="mt-8 rounded-lg border border-dashed border-border p-8 text-sm">
          No published plans are available. Please try again later.
        </p>
      ) : (
        <div className="mt-8 divide-y divide-border overflow-hidden rounded-lg border border-border bg-background">
          {plans.map((plan) => (
            <article key={plan.id} className="grid gap-5 p-6 md:grid-cols-[1.2fr_1fr] md:gap-10">
              <div>
                <h2 className="text-xl font-semibold text-navy">{plan.name}</h2>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  {descriptions[plan.code]}
                </p>
                <p className="mt-4 flex items-center gap-2 text-sm font-medium">
                  <Users className="h-4 w-4 text-teal-strong" aria-hidden="true" />
                  {plan.maximumSeats === 1
                    ? "1 seat"
                    : `${plan.minimumSeats} seats minimum${plan.maximumSeats ? ` · up to ${plan.maximumSeats}` : ""}`}
                </p>
              </div>
              <div className="border-l-2 border-teal/25 pl-5">
                <p className="flex items-center gap-2 text-sm font-semibold text-navy">
                  {plan.code === "free" ? (
                    <Check className="h-4 w-4 text-teal-strong" aria-hidden="true" />
                  ) : (
                    <LockKeyhole className="h-4 w-4 text-teal-strong" aria-hidden="true" />
                  )}
                  {plan.code === "free"
                    ? "No payment required"
                    : plan.code === "enterprise"
                      ? "Commercial terms negotiated separately"
                      : "Pricing has not been configured"}
                </p>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  {plan.code === "free"
                    ? "Evaluation limits are configured by the platform. Engineering access remains subject to feature and validation gates."
                    : "Paid engineering access requires activation through a future verified commercial process. No payment is collected here."}
                </p>
                <p className="mt-3 text-xs text-muted-foreground">Plan version {plan.version}</p>
              </div>
            </article>
          ))}
        </div>
      )}
      <p className="mt-5 flex items-start gap-2 text-sm leading-6 text-muted-foreground">
        <LockKeyhole className="mt-1 h-4 w-4 shrink-0 text-teal-strong" aria-hidden="true" />
        Model predictions remain unavailable pending model-owner validation. A plan selection does
        not unlock predictions.
      </p>
    </section>
  );
}
