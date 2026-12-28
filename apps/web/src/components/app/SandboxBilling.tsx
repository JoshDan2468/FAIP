import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { FlaskConical, LockKeyhole, RefreshCw } from "lucide-react";
import { z } from "zod";
import {
  sandboxBillingSchema,
  sandboxCheckoutInputSchema,
  sandboxCommandResponseSchema,
  sandboxSeatInputSchema,
  sandboxPreviewInputSchema,
  sandboxPreviewSchema,
} from "@faip/contracts";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type Billing = z.infer<typeof sandboxBillingSchema>;
type Result = z.infer<typeof sandboxCommandResponseSchema>;
type Checkout = z.infer<typeof sandboxCheckoutInputSchema>;
type Seats = z.infer<typeof sandboxSeatInputSchema>;
type Preview = z.infer<typeof sandboxPreviewSchema>;
type PreviewInput = z.infer<typeof sandboxPreviewInputSchema>;
const label = (value: string) => value.replaceAll("_", " ");
const date = (value: string | null) =>
  value ? new Date(value).toISOString().replace("T", " ").replace(".000Z", " UTC") : "Not recorded";

export function SandboxBilling({
  data,
  onCheckout,
  onSeats,
  onCancel,
  onRefresh,
  onRecovery,
}: {
  data: Billing;
  onCheckout(input: Checkout): Promise<Result>;
  onSeats(input: Seats): Promise<Result>;
  onCancel(input: { expectedVersion: number; requestId: string }): Promise<Result>;
  onRefresh(): Promise<void>;
  onPreview(input: PreviewInput): Promise<Preview>;
  onRecovery(input: { expectedVersion: number; requestId: string }): Promise<{ url: string }>;
}) {
  const [interval, setInterval] = useState<"month" | "year">(data.agreement?.interval ?? "month");
  const [quantity, setQuantity] = useState(String(data.agreement?.seats ?? 2));
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [watching, setWatching] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const actionPending = useRef(false);
  const pollCount = useRef(0);
  const refreshing = useRef(false);
  useEffect(() => {
    if (!watching) return;
    const timer = window.setInterval(() => {
      if (refreshing.current) return;
      pollCount.current++;
      refreshing.current = true;
      void onRefresh()
        .catch(() => {
          setError("Unable to refresh payment status. Try again.");
          setWatching(false);
        })
        .finally(() => {
          refreshing.current = false;
        });
      if (pollCount.current >= 12) setWatching(false);
    }, 3000);
    return () => window.clearInterval(timer);
  }, [watching, onRefresh]);

  async function openCheckout(transactionId: string) {
    if (!data.clientToken?.startsWith("test_") || !/^txn_[a-z\d]+$/.test(transactionId))
      throw new Error("A valid sandbox checkout is unavailable.");
    const { initializePaddle } = await import("@paddle/paddle-js");
    const paddle = await initializePaddle({
      environment: "sandbox",
      token: data.clientToken,
      eventCallback(event) {
        if (event.name === "checkout.completed" || event.name === "checkout.closed") {
          setNotice("Checkout closed. Payment status is confirmed by the server, not this page.");
          pollCount.current = 0;
          setWatching(true);
          void onRefresh().catch(() => setError("Unable to refresh payment status. Try again."));
        }
      },
    });
    if (!paddle) throw new Error("Sandbox checkout could not load. Please try again.");
    // Transaction and price are created by the server. Never pass client items or amounts.
    paddle.Checkout.open({ transactionId });
  }
  async function act(work: () => Promise<Result>, checkout = false) {
    if (
      !data.enabled ||
      !data.canManage ||
      (!agreementEditable && !(checkout && checkoutEligible)) ||
      busy ||
      actionPending.current
    )
      return;
    actionPending.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = sandboxCommandResponseSchema.parse(await work());
      setNotice("Request recorded. Access changes only after server verification.");
      pollCount.current = 0;
      setWatching(true);
      if (checkout && result.transactionId) {
        try {
          await openCheckout(result.transactionId);
        } catch {
          setError(
            "The request was recorded, but checkout could not open. Refresh the billing status before trying again.",
          );
        }
      }
      try {
        await onRefresh();
      } catch {
        setError(
          "The request was recorded, but billing status could not be refreshed. Refresh before trying again.",
        );
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to complete this billing request.");
    } finally {
      actionPending.current = false;
      setBusy(false);
    }
  }
  function input() {
    return {
      seats: Number(quantity),
      expectedVersion: data.version,
      requestId: crypto.randomUUID(),
    };
  }
  async function recoverPayment() {
    if (!recoveryAvailable || busy) return;
    setBusy(true);
    setError("");
    try {
      const { url } = await onRecovery({
        expectedVersion: data.version,
        requestId: crypto.randomUUID(),
      });
      const target = new URL(url);
      if (
        target.protocol !== "https:" ||
        target.hostname !== "sandbox-customer-portal.paddle.com" ||
        target.port ||
        target.username ||
        target.password
      )
        throw new Error("The sandbox payment portal is unavailable.");
      window.location.assign(target.href);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to open the sandbox payment portal.",
      );
      setBusy(false);
    }
  }
  const agreementEditable =
    !data.agreement ||
    (data.agreement.status === "active" &&
      data.agreement.paidUntil !== null &&
      Date.parse(data.agreement.paidUntil) > Date.now() &&
      data.agreement.cancelAt === null &&
      data.agreement.pendingSeats === null);
  const disabled = busy || !data.enabled || !data.canManage || !agreementEditable;
  const checkoutEligible = !data.agreement || data.agreement.status === "pending_activation";
  const checkoutDisabled = busy || !data.enabled || !data.canManage || !checkoutEligible;
  const recoveryAvailable =
    data.enabled &&
    data.canManage &&
    data.agreement?.status === "past_due" &&
    data.agreement.recoveryUntil !== null &&
    Date.parse(data.agreement.recoveryUntil) > Date.now();
  return (
    <section
      aria-labelledby="sandbox-billing-heading"
      className="mt-8 overflow-hidden rounded-lg border border-teal/35 bg-background"
    >
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-teal/25 bg-teal-soft p-6">
        <div>
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-teal-strong">
            <FlaskConical className="h-4 w-4" aria-hidden="true" /> Sandbox only
          </p>
          <h2 id="sandbox-billing-heading" className="mt-2 text-xl font-semibold text-navy">
            Test billing
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
            Professional Team test prices: $20 USD per seat monthly or $200 annually, excluding tax.
            Two seats minimum. These fixtures are not approved live prices. No real payments.
          </p>
        </div>
        <Button
          variant="outline"
          disabled={busy}
          onClick={() =>
            void onRefresh().catch(() => setError("Unable to refresh payment status. Try again."))
          }
        >
          <RefreshCw className="mr-2 h-4 w-4" aria-hidden="true" /> Refresh status
        </Button>
      </header>
      <div className="space-y-6 p-6">
        {!data.enabled && (
          <p
            role="status"
            className="rounded-md border border-border bg-muted/40 p-4 text-sm leading-6"
          >
            Sandbox checkout unavailable.{" "}
            {data.reason ?? "Sandbox billing has not been configured."}
          </p>
        )}
        <div className="grid gap-6 md:grid-cols-2">
          <section aria-labelledby="verified-billing-heading">
            <h3 id="verified-billing-heading" className="font-semibold">
              Verified billing status
            </h3>
            {data.agreement ? (
              <dl className="mt-3 space-y-3 text-sm">
                {[
                  ["Status", label(data.agreement.status)],
                  [
                    data.agreement.paidUntil === null
                      ? "Requested seats (unfunded)"
                      : data.agreement.status === "active" &&
                          Date.parse(data.agreement.paidUntil) > Date.now()
                        ? "Current funded seat capacity"
                        : "Last funded seat capacity",
                    String(data.agreement.seats),
                  ],
                  ["Billing interval", data.agreement.interval === "month" ? "Monthly" : "Annual"],
                  ["Paid through", date(data.agreement.paidUntil)],
                  ["Recovery cutoff", date(data.agreement.recoveryUntil)],
                  [
                    "Scheduled seat capacity",
                    data.agreement.pendingSeats === null
                      ? "No reduction scheduled"
                      : String(data.agreement.pendingSeats),
                  ],
                  [
                    "Seat change effective",
                    data.agreement.pendingSeats === null
                      ? "Not scheduled"
                      : date(data.agreement.changeAt),
                  ],
                  [
                    "Cancellation effective",
                    data.agreement.cancelAt ? date(data.agreement.cancelAt) : "Not scheduled",
                  ],
                ].map(([name, value]) => (
                  <div
                    key={name}
                    className="flex flex-wrap justify-between gap-2 border-b border-border pb-2"
                  >
                    <dt className="text-muted-foreground">{name}</dt>
                    <dd className="font-medium">{value}</dd>
                  </div>
                ))}
                <div>
                  <dt className="text-muted-foreground">Provider subscription reference</dt>
                  <dd className="mt-1 break-all font-mono text-xs">
                    {data.agreement.providerReference}
                  </dd>
                </div>
              </dl>
            ) : (
              <p className="mt-3 text-sm leading-6 text-muted-foreground">
                No verified Paddle sandbox subscription yet. A saved plan or checkout redirect does
                not confirm payment.
              </p>
            )}
          </section>
          <section aria-labelledby="sandbox-controls-heading">
            <h3 id="sandbox-controls-heading" className="font-semibold">
              Sandbox subscription controls
            </h3>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">
              Every billing change requires recent MFA verification by the server.{" "}
              <Link to="/two-factor" className="font-medium text-teal-strong underline">
                Verify MFA
              </Link>{" "}
              or{" "}
              <Link to="/security" className="font-medium text-teal-strong underline">
                set up an authenticator
              </Link>
              .
            </p>
            {data.canManage ? (
              <form
                className="mt-4 space-y-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  const parsed = data.agreement
                    ? sandboxSeatInputSchema.safeParse(input())
                    : sandboxCheckoutInputSchema.safeParse({ ...input(), interval });
                  if (!parsed.success) {
                    setError("Use a whole seat quantity between 2 and 100,000.");
                    return;
                  }
                  if (data.agreement && parsed.data.seats > data.agreement.seats) {
                    setError(
                      "Immediate seat increases are disabled until the provider guarantees the approved charge.",
                    );
                    return;
                  }
                  if (data.agreement)
                    void act(() => onSeats(sandboxSeatInputSchema.parse(parsed.data)));
                  else
                    void act(() => onCheckout(sandboxCheckoutInputSchema.parse(parsed.data)), true);
                }}
              >
                {!agreementEditable && (
                  <p className="rounded-md border border-border bg-muted/40 p-3 text-sm leading-6">
                    This agreement is read only while payment is unresolved, coverage has ended, or
                    a renewal change or cancellation is scheduled. No replacement checkout is
                    created from this page.
                  </p>
                )}
                {!data.agreement && (
                  <div>
                    <label htmlFor="sandbox-interval" className="mb-2 block text-sm font-medium">
                      Sandbox billing frequency
                    </label>
                    <select
                      id="sandbox-interval"
                      value={interval}
                      disabled={disabled}
                      onChange={(event) => setInterval(event.target.value as "month" | "year")}
                      className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    >
                      <option value="month">Monthly · $20 per seat + tax</option>
                      <option value="year">Annual · $200 per seat + tax</option>
                    </select>
                  </div>
                )}
                <div>
                  <label htmlFor="sandbox-seats" className="mb-2 block text-sm font-medium">
                    Sandbox seat quantity
                  </label>
                  <input
                    id="sandbox-seats"
                    type="number"
                    min={2}
                    max={100000}
                    step={1}
                    required
                    value={quantity}
                    disabled={disabled}
                    onChange={(event) => setQuantity(event.target.value)}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  />
                </div>
                <p className="text-xs leading-5 text-muted-foreground">
                  Immediate seat increases are disabled until the provider guarantees the approved
                  charge. Decreases apply at renewal without an automatic refund during the cycle.
                  Recovery lasts seven days with no unfunded access to paid features.
                </p>
                <div className="flex flex-wrap gap-3">
                  <Button
                    type="submit"
                    disabled={
                      disabled || Boolean(data.agreement && Number(quantity) > data.agreement.seats)
                    }
                  >
                    {busy
                      ? "Submitting…"
                      : data.agreement
                        ? "Request seat change"
                        : "Open sandbox checkout"}
                  </Button>
                  {data.agreement && !data.agreement.cancelAt && (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={disabled}
                      onClick={() => setConfirmCancel(true)}
                    >
                      Cancel at period end
                    </Button>
                  )}
                </div>
              </form>
            ) : (
              <p className="mt-4 text-sm text-muted-foreground">
                Only an organisation owner can change billing. Your billing information is read
                only.
              </p>
            )}
            {recoveryAvailable && (
              <div className="mt-4 rounded-md border border-teal/30 bg-teal-soft p-4">
                <p className="text-sm leading-6">
                  Your seven day recovery window is open. Update the payment method in Paddle's
                  sandbox portal. Paid features remain unavailable until the server verifies funded
                  coverage.
                </p>
                <Button
                  className="mt-3"
                  variant="outline"
                  disabled={busy}
                  onClick={() => void recoverPayment()}
                >
                  Update payment method in sandbox
                </Button>
              </div>
            )}
          </section>
        </div>
        <Dialog open={confirmCancel} onOpenChange={(open) => !busy && setConfirmCancel(open)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Request cancellation at period end?</DialogTitle>
              <DialogDescription>
                A cancellation request will be submitted. The server must verify the provider's
                status before access changes.
              </DialogDescription>
            </DialogHeader>
            <div className="flex justify-end gap-3">
              <Button variant="outline" disabled={busy} onClick={() => setConfirmCancel(false)}>
                Keep subscription
              </Button>
              <Button
                disabled={busy}
                onClick={() => {
                  setConfirmCancel(false);
                  void act(() =>
                    onCancel({ expectedVersion: data.version, requestId: crypto.randomUUID() }),
                  );
                }}
              >
                Confirm cancellation
              </Button>
            </div>
          </DialogContent>
        </Dialog>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="text-sm text-teal-strong">
            {notice}
          </p>
        )}
        <section aria-labelledby="sandbox-activity-heading">
          <h3 id="sandbox-activity-heading" className="font-semibold">
            Recent sandbox requests
          </h3>
          {!data.operations.length ? (
            <p className="mt-3 text-sm text-muted-foreground">
              No sandbox billing requests recorded.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-border">
              {data.operations.map((operation) => (
                <li key={operation.id} className="py-3 text-sm">
                  <div className="flex flex-wrap justify-between gap-2">
                    <span className="font-medium capitalize">
                      {label(operation.kind)} · {operation.seats} seats
                    </span>
                    <span>{label(operation.state)}</span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">{date(operation.createdAt)}</p>
                  {operation.reasonCode === "PRORATION_CONFIRMATION_REQUIRED" && (
                    <p className="mt-2 text-sm leading-6 text-muted-foreground">
                      The provider quote exceeded your approved limit. No charge for a seat change
                      was attempted. Immediate seat increases remain disabled until the provider
                      guarantees the approved charge.
                    </p>
                  )}
                  {operation.reasonCode === "IMMEDIATE_SEAT_INCREASE_DISABLED" && (
                    <p className="mt-2 text-sm leading-6 text-muted-foreground">
                      This increase was blocked before a provider charge was attempted. Immediate
                      seat increases remain disabled until the approved charge can be guaranteed.
                    </p>
                  )}
                  {operation.reasonCode === "PRORATION_LIMIT_EXCEEDED" && (
                    <p className="mt-2 text-sm leading-6 text-destructive">
                      The verified charge exceeded your approved limit. Additional seats have not
                      been activated. This request needs billing review; do not submit it again.
                    </p>
                  )}
                  {operation.transactionId && (
                    <p className="mt-2 break-all font-mono text-xs">{operation.transactionId}</p>
                  )}
                  {operation.kind === "checkout" &&
                    operation.transactionId &&
                    operation.state === "accepted" &&
                    checkoutEligible && (
                      <Button
                        className="mt-2"
                        size="sm"
                        variant="outline"
                        disabled={checkoutDisabled}
                        onClick={() =>
                          void act(
                            async () => ({
                              operationId: operation.id,
                              state: operation.state,
                              transactionId: operation.transactionId,
                            }),
                            true,
                          )
                        }
                      >
                        Resume sandbox checkout
                      </Button>
                    )}
                </li>
              ))}
            </ul>
          )}
        </section>
        <p className="flex items-start gap-2 border-t border-border pt-4 text-xs leading-5 text-muted-foreground">
          <LockKeyhole className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          Live billing remains disabled. Trials, discounts and Enterprise invoicing are unavailable.
          Model predictions remain closed pending model owner validation.
        </p>
      </div>
    </section>
  );
}
