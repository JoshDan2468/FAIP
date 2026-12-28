import { useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { LockKeyhole, Users } from "lucide-react";
import {
  subscriptionConfigurationSchema,
  type BillingPlan,
  type CurrentSubscription,
  type SubscriptionConfiguration,
  type currentEntitlementsSchema,
} from "@faip/contracts";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const stateLabel = (state: string) => state.replaceAll("_", " ");
export function OrganisationBilling({
  current,
  plans,
  entitlements,
  onConfigure,
  onCancel,
  sandboxAvailable = false,
  managementOnly = false,
  allowSeatManagement = true,
}: {
  current: CurrentSubscription;
  plans: BillingPlan[];
  entitlements: z.infer<typeof currentEntitlementsSchema>;
  onConfigure(input: SubscriptionConfiguration): Promise<void>;
  onCancel(version: number): Promise<void>;
  sandboxAvailable?: boolean;
  managementOnly?: boolean;
  allowSeatManagement?: boolean;
}) {
  const sub = current.subscription;
  const [planId, setPlanId] = useState(sub?.planVersionId ?? plans[0]?.id ?? "");
  const [quantity, setQuantity] = useState(String(sub?.seatQuantity ?? 1));
  const [confirmCancel, setConfirmCancel] = useState(false);
  const pending = useRef(false);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const plan = plans.find((item) => item.id === planId);
  const editable =
    !sub || ["free", "pending_activation", "cancelled", "expired"].includes(sub.status);
  async function act(work: () => Promise<void>, message: string) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await work();
      setNotice(message);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to save. Please try again.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return (
    <section aria-labelledby="billing-heading">
      {!managementOnly && (
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-teal-strong">
              Organisation access
            </p>
            <h2 id="billing-heading" className="mt-2 text-2xl font-semibold text-navy">
              Plan & seats
            </h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Capacity for this workspace. No payments are processed.
            </p>
          </div>
          <Link
            to="/plans"
            className="text-sm font-medium text-teal-strong underline underline-offset-4"
          >
            Compare plans
          </Link>
        </div>
      )}
      {!managementOnly && (
        <div className="mt-6 grid gap-6 lg:grid-cols-[1.15fr_1fr]">
          <section
            className="engineering-current-plan-card rounded-lg border border-border p-6"
            aria-label="Current plan"
          >
            <p className="text-sm text-white/75">Current plan</p>
            <h3 className="mt-2 text-2xl font-semibold">
              {sub
                ? (plans.find((item) => item.code === sub.planCode)?.name ??
                  stateLabel(sub.planCode))
                : "No plan configured"}
            </h3>
            <p className="mt-3 text-sm capitalize text-white/80">
              {sub ? stateLabel(sub.status) : "Choose a plan to establish seat capacity"}
            </p>
            {sub?.status === "pending_activation" && (
              <p className="mt-4 border-t border-white/20 pt-4 text-sm leading-6 text-white/80">
                This is a saved configuration. Paid access has not been activated and no payment is
                due through this application.
              </p>
            )}
          </section>
          <section
            className="rounded-lg border border-border bg-background p-6"
            aria-labelledby="seats-heading"
          >
            <h3 id="seats-heading" className="flex items-center gap-2 text-sm font-semibold">
              <Users className="h-4 w-4 text-teal-strong" aria-hidden="true" /> Seat capacity
            </h3>
            <dl className="mt-5 grid grid-cols-3 gap-3">
              {[
                ["Allocated", sub ? current.seats.allocated : "Not available"],
                ["Available", current.seats.available ?? "Not available"],
                ["Quantity", current.seats.quantity ?? "Not available"],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className="mt-2 font-mono text-2xl text-navy">{value}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-5 text-xs leading-6 text-muted-foreground">
              {current.seats.activeMembers} active members · {current.seats.pendingInvitations}{" "}
              pending invitations. Every active member occupies one seat. Invitations reserve none;
              accepting requires capacity.
            </p>
          </section>
        </div>
      )}
      <section
        className={`${managementOnly ? "" : "mt-6 "}rounded-lg border border-border bg-background p-6`}
        aria-labelledby="configuration-heading"
      >
        <h3 id="configuration-heading" className="font-semibold">
          Subscription configuration
        </h3>
        {current.canManage && editable ? (
          <form
            className="mt-4"
            onSubmit={(event) => {
              event.preventDefault();
              const parsed = subscriptionConfigurationSchema.safeParse({
                planVersionId: planId,
                seatQuantity: allowSeatManagement ? Number(quantity) : 1,
                expectedVersion: sub?.version ?? 0,
              });
              if (
                !parsed.success ||
                !plan ||
                (allowSeatManagement && Number(quantity) < plan.minimumSeats) ||
                (allowSeatManagement &&
                  plan.maximumSeats !== null &&
                  Number(quantity) > plan.maximumSeats)
              ) {
                setError("Choose a published plan and a seat quantity within its limits.");
                return;
              }
              if (allowSeatManagement && Number(quantity) < current.seats.activeMembers) {
                setError(
                  "Seat quantity must cover every active member. Remove members before reducing capacity.",
                );
                return;
              }
              void act(
                () => onConfigure(parsed.data),
                "Subscription configuration saved. No payment was processed.",
              );
            }}
          >
            <div
              className={allowSeatManagement ? "grid gap-4 sm:grid-cols-[1fr_10rem]" : "grid gap-4"}
            >
              <div>
                <label htmlFor="billing-plan" className="mb-2 block text-sm font-medium">
                  Plan
                </label>
                <select
                  id="billing-plan"
                  className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm"
                  value={planId}
                  disabled={busy}
                  onChange={(event) => {
                    setPlanId(event.target.value);
                    const selected = plans.find((item) => item.id === event.target.value);
                    if (selected)
                      if (allowSeatManagement)
                        setQuantity(
                          String(
                            Math.max(
                              selected.minimumSeats,
                              selected.maximumSeats === 1 ? 1 : current.seats.activeMembers,
                            ),
                          ),
                        );
                  }}
                >
                  {plans.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </div>
              {allowSeatManagement && (
                <div>
                  <label htmlFor="billing-seats" className="mb-2 block text-sm font-medium">
                    Seat quantity
                  </label>
                  <input
                    id="billing-seats"
                    type="number"
                    step="1"
                    min={plan?.minimumSeats ?? 1}
                    max={plan?.maximumSeats ?? 100000}
                    className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm"
                    value={quantity}
                    disabled={busy}
                    required
                    onChange={(event) => setQuantity(event.target.value)}
                  />
                </div>
              )}
            </div>
            <p className="mt-3 text-xs leading-6 text-muted-foreground">
              {plan?.code === "professional_team"
                ? "Professional Team requires at least two seats. "
                : ""}
              Saving a paid plan leaves it pending activation. Sign in again before saving if your
              authentication is older than five minutes; accounts with MFA must also verify their
              second factor.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Button disabled={busy || plans.length === 0} type="submit">
                {busy ? "Saving…" : "Save configuration"}
              </Button>
              {sub && ["free", "pending_activation"].includes(sub.status) && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => setConfirmCancel(true)}
                >
                  Cancel configuration
                </Button>
              )}
            </div>
            <Dialog open={confirmCancel} onOpenChange={(open) => !busy && setConfirmCancel(open)}>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Cancel configuration?</DialogTitle>
                  <DialogDescription>
                    This cancels the saved free or pending subscription configuration. Team
                    memberships remain unchanged.
                  </DialogDescription>
                </DialogHeader>
                <div className="flex justify-end gap-3">
                  <Button variant="outline" disabled={busy} onClick={() => setConfirmCancel(false)}>
                    Keep configuration
                  </Button>
                  <Button
                    disabled={busy}
                    onClick={() => {
                      if (!sub) return;
                      setConfirmCancel(false);
                      void act(
                        () => onCancel(sub.version),
                        "Configuration cancelled. Memberships are unchanged.",
                      );
                    }}
                  >
                    Confirm cancellation
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          </form>
        ) : (
          <p className="mt-3 text-sm leading-6 text-muted-foreground">
            {current.canManage
              ? "This subscription requires a verified commercial process before its configuration can change. Payment operations are unavailable."
              : "Only an organisation owner can change the plan or seat quantity."}
          </p>
        )}
        {error && (
          <p role="alert" className="mt-4 text-sm text-destructive">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="mt-4 text-sm text-teal-strong">
            {notice}
          </p>
        )}
      </section>
      {!managementOnly && (
        <section
          className="mt-6 rounded-lg border border-border bg-background p-6"
          aria-labelledby="access-heading"
        >
          <h3 id="access-heading" className="font-semibold">
            Feature access
          </h3>
          <ul className="mt-4 divide-y divide-border">
            {entitlements.decisions.map((item) => (
              <li key={item.feature} className="flex flex-wrap justify-between gap-2 py-3 text-sm">
                <span>
                  {item.feature === "workspace.read"
                    ? "Workspace access"
                    : item.feature === "assessments.write"
                      ? "Engineering assessments"
                      : "Model predictions"}
                </span>
                <span className={item.allowed ? "text-teal-strong" : "text-muted-foreground"}>
                  {item.allowed ? "Allowed" : stateLabel(item.reason)}
                  {item.monthlyLimit !== null
                    ? ` · ${item.used} / ${item.monthlyLimit} this month`
                    : ""}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {!managementOnly && (
        <aside className="mt-6 flex items-start gap-3 rounded-lg border border-teal/25 bg-teal-soft p-5 text-sm leading-6">
          <LockKeyhole className="mt-1 h-4 w-4 shrink-0 text-teal-strong" aria-hidden="true" />
          <div>
            <h3 className="font-semibold">
              {sandboxAvailable ? "Live payments disabled" : "Payment actions unavailable"}
            </h3>
            <p className="mt-1 text-muted-foreground">
              {sandboxAvailable
                ? "Use the sandbox controls below to test billing. This foundation configuration does not change a Paddle-managed agreement. Live payments remain disabled."
                : "Checkout, invoices and payment history are not available. Paid plan selection does not activate engineering features."}{" "}
              Model predictions remain closed pending model owner validation.
            </p>
            {!sandboxAvailable && (
              <Button disabled variant="outline" className="mt-3">
                Checkout unavailable
              </Button>
            )}
          </div>
        </aside>
      )}
    </section>
  );
}
