import { useState } from "react";
import { Link } from "@tanstack/react-router";
import type {
  BillingPlan,
  CurrentSubscription,
  CustomerSubscriptionSummary,
  EngineeringSummary,
  SubscriptionConfiguration,
  EntitlementDecision,
} from "@faip/contracts";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { OrganisationBilling } from "@/components/app/OrganisationBilling";

const iconRoot = "/icons/fluent-emoji-3d";
const label = (value: string) => value.replaceAll("_", " ");

function UsageMetric({
  title,
  value,
  description,
}: {
  title: string;
  value: string;
  description: string;
}) {
  return (
    <div className="plan-usage-metric">
      <div className="plan-usage-metric-heading">
        <h3>{title}</h3>
        <strong>{value}</strong>
      </div>
      <p>{description}</p>
    </div>
  );
}

export function PlanUsagePage({
  organisationId,
  personal,
  current,
  currentDetails,
  plans,
  entitlements,
  engineering,
  onConfigure,
  onCancel,
}: {
  organisationId: string;
  personal: boolean;
  current: CustomerSubscriptionSummary;
  currentDetails: CurrentSubscription | null;
  plans: BillingPlan[];
  entitlements: EntitlementDecision[];
  engineering: EngineeringSummary | null;
  onConfigure(input: SubscriptionConfiguration): Promise<void>;
  onCancel(version: number): Promise<void>;
}) {
  const [manageOpen, setManageOpen] = useState(false);
  const subscription = current.subscription;
  const plan = subscription ? plans.find((item) => item.code === subscription.planCode) : undefined;
  const confirmedFree = subscription?.planCode === "free" && subscription.status === "free";
  const predictionUsage = entitlements.find((item) => item.feature === "predictions.execute");

  return (
    <div className="plan-usage-page">
      <header className="plan-usage-page-heading">
        <h1>Plan &amp; Usage</h1>
        <p>Manage your subscription and engineering usage.</p>
      </header>

      <div className="plan-usage-grid">
        <section
          className="plan-usage-card plan-current-card"
          aria-labelledby="current-plan-heading"
        >
          <div className="plan-usage-card-heading">
            <h2 id="current-plan-heading">Current plan</h2>
            <span className={`plan-status-badge${subscription ? "" : " is-unavailable"}`}>
              {subscription ? label(subscription.status) : "Unavailable"}
            </span>
          </div>
          <div className="plan-current-summary">
            <img src={`${iconRoot}/credit-card.png`} alt="" aria-hidden="true" />
            <h3>
              {plan?.name ??
                (subscription
                  ? "Plan details unavailable"
                  : "Subscription information unavailable")}
            </h3>
            <p className="plan-current-price">
              {confirmedFree
                ? "No payment required"
                : subscription
                  ? "Pricing unavailable"
                  : "Price unavailable"}
            </p>
            <p className="plan-current-description">
              {confirmedFree
                ? "Your workspace has free access. No paid subscription is active."
                : subscription
                  ? "Current pricing and billing terms are not available in the subscription record."
                  : "The subscription service did not confirm a current plan."}
            </p>
            {current.canManage && currentDetails ? (
              <Button
                type="button"
                className="plan-current-action"
                onClick={() => setManageOpen(true)}
              >
                Manage subscription
              </Button>
            ) : (
              <Button asChild className="plan-current-action">
                <Link to="/plans">Explore plans</Link>
              </Button>
            )}
          </div>
          <dl className="plan-current-facts">
            <div>
              <dt>Billing cycle</dt>
              <dd>{confirmedFree ? "No paid subscription" : "Not available"}</dd>
            </div>
            <div>
              <dt>Next payment</dt>
              <dd>{confirmedFree ? "Not applicable" : "Not available"}</dd>
            </div>
          </dl>
        </section>

        <section className="plan-usage-card" aria-labelledby="plan-usage-heading">
          <div className="plan-usage-card-heading">
            <h2 id="plan-usage-heading">Plan usage</h2>
            <span className="plan-status-badge">Workspace records</span>
          </div>
          <p className="plan-usage-intro">
            Counts reflect saved engineering records. No project or asset quota is configured.
          </p>
          <div className="plan-usage-metrics">
            <UsageMetric
              title="Predictions"
              value="Unavailable"
              description={
                predictionUsage?.reason === "model_validation_required"
                  ? "Prediction execution is not enabled. Usage tracking is unavailable."
                  : "Prediction usage tracking is unavailable."
              }
            />
            <UsageMetric
              title="Projects"
              value={engineering ? String(engineering.projects.count) : "Unavailable"}
              description={
                engineering
                  ? "Saved projects in this workspace"
                  : "Project count could not be loaded"
              }
            />
            <UsageMetric
              title="Pipeline assets"
              value={engineering ? String(engineering.assets.count) : "Unavailable"}
              description={
                engineering
                  ? "Saved pipeline assets in this workspace"
                  : "Asset count could not be loaded"
              }
            />
          </div>
        </section>

        <section className="plan-usage-card" aria-labelledby="payment-method-heading">
          <div className="plan-usage-card-heading">
            <h2 id="payment-method-heading">Payment method</h2>
          </div>
          <div className="plan-payment-empty">
            <img src={`${iconRoot}/credit-card.png`} alt="" aria-hidden="true" />
            <div>
              <h3>
                {confirmedFree ? "No payment method required" : "Payment information unavailable"}
              </h3>
              <p>
                {confirmedFree
                  ? "There is no paid subscription for this workspace."
                  : "Payment method details are not available from the subscription service."}
              </p>
            </div>
          </div>
          <p className="plan-payment-note">
            {confirmedFree
              ? "Payment details can be managed if an approved paid subscription becomes available."
              : "No payment action is available from this page."}
          </p>
        </section>

        <section
          className="plan-usage-card plan-invoice-card"
          aria-labelledby="billing-history-heading"
        >
          <div className="plan-usage-card-heading">
            <h2 id="billing-history-heading">Billing history</h2>
          </div>
          <div className="plan-invoice-empty">
            <img src={`${iconRoot}/reports-page.png`} alt="" aria-hidden="true" />
            <h3>Billing history unavailable</h3>
            <p>Invoice retrieval is not currently available for this account.</p>
          </div>
        </section>
      </div>

      <p className="plan-usage-support">
        Need help with your subscription?{" "}
        <Link to="/app/workspaces/$organisationId/help" params={{ organisationId }}>
          Help &amp; Support
        </Link>
      </p>

      {currentDetails && current.canManage && (
        <Dialog open={manageOpen} onOpenChange={setManageOpen}>
          <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Manage subscription</DialogTitle>
              <DialogDescription>
                Configure the workspace plan using the published options. Paid access remains
                pending until an approved payment process is available.
              </DialogDescription>
            </DialogHeader>
            <OrganisationBilling
              current={currentDetails}
              plans={plans}
              entitlements={{
                organisationId,
                decisions: entitlements,
                modelValidationApproved: false,
              }}
              onConfigure={onConfigure}
              onCancel={onCancel}
              managementOnly
              allowSeatManagement={!personal}
            />
          </DialogContent>
        </Dialog>
      )}
      <span className="sr-only" aria-live="polite">
        {subscription
          ? `Current plan ${plan?.name ?? subscription.planCode}, status ${label(subscription.status)}`
          : "Subscription information unavailable"}
      </span>
    </div>
  );
}
