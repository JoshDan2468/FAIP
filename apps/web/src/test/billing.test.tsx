import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { BillingPlan, CurrentSubscription } from "@faip/contracts";
import { OrganisationBilling } from "@/components/app/OrganisationBilling";
import { SubscriptionPlans } from "@/components/app/SubscriptionPlans";
import { SubscriptionReport } from "@/components/admin/SubscriptionReport";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ to, children, ...props }: { to: string; children: ReactNode }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}));
const org = "00000000-0000-4000-8000-000000000001";
const free = "00000000-0000-4000-8000-000000000002";
const team = "00000000-0000-4000-8000-000000000003";
const plans: BillingPlan[] = [
  {
    id: free,
    code: "free",
    name: "Free",
    version: 1,
    minimumSeats: 1,
    maximumSeats: 1,
    entitlements: [],
    commercialTerms: "no_payment_required",
  },
  {
    id: team,
    code: "professional_team",
    name: "Professional Team",
    version: 1,
    minimumSeats: 2,
    maximumSeats: null,
    entitlements: [],
    commercialTerms: "not_configured",
  },
];
const current: CurrentSubscription = {
  subscription: null,
  seats: {
    quantity: null,
    allocated: 0,
    available: null,
    activeMembers: 1,
    pendingInvitations: 2,
    reservationPolicy: "active_members_only",
  },
  canManage: true,
  paymentsEnabled: false,
};
const entitlements = {
  organisationId: org,
  decisions: [
    {
      feature: "predictions.execute" as const,
      allowed: false,
      reason: "model_validation_required" as const,
      monthlyLimit: null,
      used: 0,
    },
  ],
  modelValidationApproved: false as const,
};
afterEach(cleanup);
function billing(
  value = current,
  save = vi.fn().mockResolvedValue(undefined),
  cancel = vi.fn().mockResolvedValue(undefined),
) {
  render(
    <OrganisationBilling
      current={value}
      plans={plans}
      entitlements={entitlements}
      onConfigure={save}
      onCancel={cancel}
    />,
  );
  return { save, cancel };
}
describe("subscription foundation UI", () => {
  it("shows honest unconfigured capacity, disabled payments and the closed model gate", () => {
    billing();
    expect(screen.getByText("No plan configured")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Checkout unavailable" })).toBeDisabled();
    expect(screen.getByText("model validation required")).toBeInTheDocument();
    expect(screen.getByText(/Invitations reserve none/)).toBeInTheDocument();
  });
  it("sends only plan version, quantity and optimistic version for a pending paid configuration", async () => {
    const { save } = billing();
    fireEvent.change(screen.getByLabelText("Plan"), { target: { value: team } });
    expect(screen.getByLabelText("Seat quantity")).toHaveValue(2);
    fireEvent.submit(screen.getByRole("button", { name: "Save configuration" }).closest("form")!);
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith({
        planVersionId: team,
        seatQuantity: 2,
        expectedVersion: 0,
      }),
    );
    expect(await screen.findByRole("status")).toHaveTextContent("No payment was processed");
    expect(screen.queryByRole("button", { name: /activate/i })).not.toBeInTheDocument();
  });
  it("rejects the two-seat minimum and insufficient membership capacity before a request", () => {
    const { save } = billing({ ...current, seats: { ...current.seats, activeMembers: 3 } });
    fireEvent.change(screen.getByLabelText("Plan"), { target: { value: team } });
    fireEvent.change(screen.getByLabelText("Seat quantity"), { target: { value: "1" } });
    fireEvent.submit(screen.getByRole("button", { name: "Save configuration" }).closest("form")!);
    expect(screen.getByRole("alert")).toHaveTextContent("within its limits");
    fireEvent.change(screen.getByLabelText("Seat quantity"), { target: { value: "2" } });
    fireEvent.submit(screen.getByRole("button", { name: "Save configuration" }).closest("form")!);
    expect(screen.getByRole("alert")).toHaveTextContent("every active member");
    expect(save).not.toHaveBeenCalled();
  });
  it("keeps members read-only and active paid subscriptions outside self-service changes", () => {
    billing({ ...current, canManage: false });
    expect(screen.queryByLabelText("Plan")).not.toBeInTheDocument();
    expect(screen.getByText(/Only an organisation owner/)).toBeInTheDocument();
    cleanup();
    billing({
      ...current,
      subscription: {
        id: org,
        organisationId: org,
        planVersionId: team,
        planCode: "professional_team",
        status: "active",
        seatQuantity: 2,
        version: 3,
        updatedAt: "2026-11-02T00:00:00.000Z",
      },
    });
    expect(screen.queryByRole("button", { name: "Save configuration" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cancel configuration" })).not.toBeInTheDocument();
  });
  it("shows server-side reauthentication errors and preserves the optimistic version", async () => {
    const save = vi.fn().mockRejectedValue(new Error("Sign in again before saving"));
    billing(
      {
        ...current,
        subscription: {
          id: org,
          organisationId: org,
          planVersionId: free,
          planCode: "free",
          status: "free",
          seatQuantity: 1,
          version: 4,
          updatedAt: "2026-11-02T00:00:00.000Z",
        },
      },
      save,
    );
    fireEvent.submit(screen.getByRole("button", { name: "Save configuration" }).closest("form")!);
    expect(await screen.findByRole("alert")).toHaveTextContent("Sign in again");
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ expectedVersion: 4 }));
  });
  it("cancels only a saved free or pending configuration with its current version", async () => {
    const { cancel } = billing({
      ...current,
      subscription: {
        id: org,
        organisationId: org,
        planVersionId: team,
        planCode: "professional_team",
        status: "pending_activation",
        seatQuantity: 2,
        version: 7,
        updatedAt: "2026-11-02T00:00:00.000Z",
      },
    });
    fireEvent.click(screen.getByRole("button", { name: "Cancel configuration" }));
    expect(cancel).not.toHaveBeenCalled();
    fireEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Confirm cancellation" }),
    );
    await waitFor(() => expect(cancel).toHaveBeenCalledWith(7));
  });
  it("renders published plan terms without invented prices and supports an empty catalog", () => {
    render(<SubscriptionPlans plans={plans} />);
    expect(screen.getByRole("button", { name: "Individual" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("heading", { name: "Free" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Team and Enterprise" }));
    expect(screen.getByText("Pricing has not been configured")).toBeInTheDocument();
    expect(screen.getByText("2 seats minimum")).toBeInTheDocument();
    expect(screen.getByText(/A plan selection does not unlock predictions/)).toBeInTheDocument();
    cleanup();
    render(<SubscriptionPlans plans={[]} />);
    expect(screen.getByText(/No published plans/)).toBeInTheDocument();
  });
  it("shows persisted admin seat aggregates and empty records without financial placeholders", () => {
    render(
      <SubscriptionReport
        data={{
          asOf: "2026-11-02T00:00:00.000Z",
          page: 1,
          size: 25,
          total: 0,
          items: [],
          totals: {
            subscriptions: 0,
            allocatedSeats: 0,
            availableSeats: 0,
            unconfiguredOrganisations: 5,
          },
          byPlan: [
            { code: "free", name: "Free", subscriptions: 0, allocatedSeats: 0, availableSeats: 0 },
          ],
          byStatus: [],
        }}
      />,
    );
    expect(screen.getByText("5")).toBeInTheDocument();
    expect(screen.getByText(/No subscription records/)).toBeInTheDocument();
    expect(screen.getByText(/not a revenue metric/)).toBeInTheDocument();
  });
});
