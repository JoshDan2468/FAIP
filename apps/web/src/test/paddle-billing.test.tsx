import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { sandboxBillingSchema } from "@faip/contracts";
import { z } from "zod";
import { SandboxBilling } from "@/components/app/SandboxBilling";

const { initialize, open } = vi.hoisted(() => ({ initialize: vi.fn(), open: vi.fn() }));
vi.mock("@paddle/paddle-js", () => ({ initializePaddle: initialize }));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ to, children, ...props }: { to: string; children: ReactNode }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}));
const operationId = "00000000-0000-4000-8000-000000000001";
const data: z.infer<typeof sandboxBillingSchema> = {
  mode: "sandbox",
  enabled: true,
  reason: null,
  clientToken: "test_fixture",
  canManage: true,
  version: 4,
  fixture: {
    currency: "USD",
    monthlyMinor: 2000,
    annualMinor: 20000,
    minimumSeats: 2,
    taxMode: "exclusive",
  },
  agreement: null,
  operations: [],
};
const result = { operationId, state: "pending", transactionId: "txn_sandboxtest" };
function show(value = data) {
  const onCheckout = vi.fn().mockResolvedValue(result),
    onSeats = vi.fn().mockResolvedValue(result),
    onCancel = vi.fn().mockResolvedValue(result),
    onRefresh = vi.fn().mockResolvedValue(undefined),
    onPreview = vi
      .fn()
      .mockResolvedValue({ currency: "USD", subtotal: 1000, tax: 200, total: 1200 }),
    onRecovery = vi.fn().mockRejectedValue(new Error("Recent MFA required"));
  render(
    <SandboxBilling
      data={value}
      {...{ onCheckout, onSeats, onCancel, onRefresh, onPreview, onRecovery }}
    />,
  );
  return { onCheckout, onSeats, onCancel, onRefresh, onPreview, onRecovery };
}
beforeEach(() => {
  vi.clearAllMocks();
  initialize.mockResolvedValue({ Checkout: { open } });
});
afterEach(cleanup);

describe("Paddle sandbox billing UI", () => {
  it("keeps an earlier consent rejection disabled without inviting another charge", () => {
    show({
      ...data,
      operations: [
        {
          id: operationId,
          kind: "increase",
          state: "failed",
          reasonCode: "PRORATION_CONFIRMATION_REQUIRED",
          transactionId: null,
          seats: 3,
          interval: "month",
          createdAt: "2026-11-02T00:00:00Z",
        },
      ],
    });
    expect(screen.getByText(/No charge for a seat change was attempted/)).toBeInTheDocument();
    expect(screen.getByText(/Immediate seat increases remain disabled/)).toBeInTheDocument();
    expect(initialize).not.toHaveBeenCalled();
  });
  it("shows an over-limit verified charge as a review exception without retrying it", () => {
    const { onSeats } = show({
      ...data,
      operations: [
        {
          id: operationId,
          kind: "increase",
          state: "unknown",
          reasonCode: "PRORATION_LIMIT_EXCEEDED",
          transactionId: "txn_exception",
          seats: 3,
          interval: "month",
          createdAt: "2026-11-02T00:00:00Z",
        },
      ],
    });
    expect(screen.getByText(/Additional seats have not been activated/)).toBeInTheDocument();
    expect(screen.getByText(/do not submit it again/)).toBeInTheDocument();
    expect(onSeats).not.toHaveBeenCalled();
  });
  it("labels pending checkout quantity as unfunded instead of paid capacity", () => {
    show({
      ...data,
      agreement: {
        status: "pending_activation",
        seats: 5,
        interval: "month",
        paidUntil: null,
        recoveryUntil: null,
        pendingSeats: null,
        changeAt: null,
        cancelAt: null,
        providerReference: "pending",
      },
    });
    expect(
      within(screen.getByText("Requested seats (unfunded)").parentElement!).getByText("5"),
    ).toBeInTheDocument();
    expect(screen.queryByText("Current funded seat capacity")).not.toBeInTheDocument();
    expect(screen.queryByText("Paid seat capacity")).not.toBeInTheDocument();
  });
  it("separates current capacity from a scheduled reduction and its provider effective date", () => {
    show({
      ...data,
      agreement: {
        status: "active",
        seats: 5,
        interval: "month",
        paidUntil: "2099-01-01T00:00:00Z",
        recoveryUntil: null,
        pendingSeats: 2,
        changeAt: "2099-01-01T00:00:00Z",
        cancelAt: null,
        providerReference: "sub_fixture",
      },
    });
    expect(
      within(screen.getByText("Current funded seat capacity").parentElement!).getByText("5"),
    ).toBeInTheDocument();
    expect(
      within(screen.getByText("Scheduled seat capacity").parentElement!).getByText("2"),
    ).toBeInTheDocument();
    expect(
      within(screen.getByText("Seat change effective").parentElement!).getByText(
        "2099-01-01 00:00:00 UTC",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Request seat change" })).toBeDisabled();
  });
  it("does not present expired coverage as current funded capacity", () => {
    show({
      ...data,
      agreement: {
        status: "active",
        seats: 2,
        interval: "month",
        paidUntil: "2020-01-01T00:00:00Z",
        recoveryUntil: null,
        pendingSeats: null,
        changeAt: null,
        cancelAt: null,
        providerReference: "sub_fixture",
      },
    });
    expect(screen.getByText("Last funded seat capacity")).toBeInTheDocument();
    expect(screen.queryByText("Current funded seat capacity")).not.toBeInTheDocument();
  });
  it("identifies fixture prices and fails closed for missing configuration", () => {
    show({ ...data, enabled: false, clientToken: null, reason: "Sandbox credentials missing" });
    expect(screen.getByText(/These fixtures are not approved live prices/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Open sandbox checkout" })).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent("Sandbox credentials missing");
    expect(initialize).not.toHaveBeenCalled();
  });
  it("leaves ordinary members read-only and links to server MFA verification", () => {
    show({ ...data, canManage: false });
    expect(screen.queryByRole("button", { name: "Open sandbox checkout" })).not.toBeInTheDocument();
    expect(screen.getByText(/Your billing information is read only/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Verify MFA" })).toHaveAttribute("href", "/two-factor");
  });
  it("submits interval, seats, version and request identity then opens only the server transaction", async () => {
    const { onCheckout } = show();
    fireEvent.change(screen.getByLabelText("Sandbox billing frequency"), {
      target: { value: "year" },
    });
    fireEvent.submit(
      screen.getByRole("button", { name: "Open sandbox checkout" }).closest("form")!,
    );
    await waitFor(() => expect(open).toHaveBeenCalledWith({ transactionId: result.transactionId }));
    expect(onCheckout).toHaveBeenCalledWith({
      interval: "year",
      seats: 2,
      expectedVersion: 4,
      requestId: expect.stringMatching(/^[a-f0-9-]{36}$/),
    });
    expect(initialize).toHaveBeenCalledWith(
      expect.objectContaining({ environment: "sandbox", token: "test_fixture" }),
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      "Access changes only after server verification",
    );
  });
  it("does not submit a below-minimum seat request", () => {
    const { onCheckout } = show();
    fireEvent.change(screen.getByLabelText("Sandbox seat quantity"), { target: { value: "1" } });
    fireEvent.submit(
      screen.getByRole("button", { name: "Open sandbox checkout" }).closest("form")!,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("between 2 and 100,000");
    expect(onCheckout).not.toHaveBeenCalled();
  });
  it("shows MFA denial from the server without opening checkout", async () => {
    render(
      <SandboxBilling
        data={data}
        onCheckout={vi.fn().mockRejectedValue(new Error("Recent MFA required"))}
        onSeats={vi.fn()}
        onCancel={vi.fn()}
        onRefresh={vi.fn()}
        onPreview={vi.fn()}
        onRecovery={vi.fn()}
      />,
    );
    fireEvent.submit(
      screen.getByRole("button", { name: "Open sandbox checkout" }).closest("form")!,
    );
    expect(await screen.findByRole("alert")).toHaveTextContent("Recent MFA required");
    expect(initialize).not.toHaveBeenCalled();
  });
  it("uses browser checkout completion only to refresh authoritative status", async () => {
    const { onRefresh } = show();
    fireEvent.submit(
      screen.getByRole("button", { name: "Open sandbox checkout" }).closest("form")!,
    );
    await waitFor(() => expect(initialize).toHaveBeenCalled());
    initialize.mock.calls[0]![0].eventCallback({ name: "checkout.completed" });
    await waitFor(() => expect(onRefresh).toHaveBeenCalled());
    expect(screen.getByText(/No verified Paddle sandbox subscription yet/)).toBeInTheDocument();
    expect(screen.queryByText("active")).not.toBeInTheDocument();
  });
  it("reports a recorded request when the follow-up status refresh fails", async () => {
    const onCheckout = vi.fn().mockResolvedValue(result);
    const onRefresh = vi.fn().mockRejectedValue(new Error("offline"));
    render(
      <SandboxBilling
        data={data}
        onCheckout={onCheckout}
        onSeats={vi.fn()}
        onCancel={vi.fn()}
        onRefresh={onRefresh}
        onPreview={vi.fn()}
        onRecovery={vi.fn()}
      />,
    );
    fireEvent.submit(
      screen.getByRole("button", { name: "Open sandbox checkout" }).closest("form")!,
    );
    expect(await screen.findByRole("alert")).toHaveTextContent("request was recorded");
    expect(screen.getByText(/Access changes only after server verification/)).toBeInTheDocument();
    expect(onCheckout).toHaveBeenCalledOnce();
  });
  it("sends seat changes and period-end cancellation with optimistic versions", async () => {
    const agreement = {
      status: "active",
      seats: 3,
      interval: "month" as const,
      paidUntil: "2099-12-01T00:00:00Z",
      recoveryUntil: null,
      pendingSeats: null,
      changeAt: null,
      cancelAt: null,
      providerReference: "sub_fixture",
    };
    const { onSeats, onCancel } = show({ ...data, agreement });
    fireEvent.change(screen.getByLabelText("Sandbox seat quantity"), { target: { value: "2" } });
    fireEvent.submit(screen.getByRole("button", { name: "Request seat change" }).closest("form")!);
    await waitFor(() =>
      expect(onSeats).toHaveBeenCalledWith({
        seats: 2,
        expectedVersion: 4,
        requestId: expect.any(String),
      }),
    );
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Cancel at period end" })).toBeEnabled(),
    );
    fireEvent.click(screen.getByRole("button", { name: "Cancel at period end" }));
    expect(onCancel).not.toHaveBeenCalled();
    fireEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Confirm cancellation" }),
    );
    await waitFor(() =>
      expect(onCancel).toHaveBeenCalledWith({ expectedVersion: 4, requestId: expect.any(String) }),
    );
    expect(screen.getByText("sub_fixture")).toBeInTheDocument();
    expect(screen.queryByLabelText("Sandbox billing frequency")).not.toBeInTheDocument();
  });
  it("keeps expired or scheduled agreements read-only without replacement checkout", () => {
    const agreement = {
      status: "cancelled",
      seats: 2,
      interval: "month" as const,
      paidUntil: "2020-01-01T00:00:00Z",
      recoveryUntil: null,
      pendingSeats: null,
      changeAt: null,
      cancelAt: null,
      providerReference: "sub_old",
    };
    show({ ...data, agreement });
    expect(screen.getByRole("button", { name: "Request seat change" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Open sandbox checkout" })).not.toBeInTheDocument();
    expect(screen.getByText(/No replacement checkout/)).toBeInTheDocument();
    cleanup();
    show({
      ...data,
      agreement: {
        ...agreement,
        status: "active",
        paidUntil: "2099-01-01T00:00:00Z",
        pendingSeats: 2,
      },
    });
    expect(screen.getByRole("button", { name: "Request seat change" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel at period end" })).toBeDisabled();
  });
  it("offers server-created async checkout references without opening them automatically", () => {
    show({
      ...data,
      agreement: {
        status: "pending_activation",
        seats: 2,
        interval: "month",
        paidUntil: null,
        recoveryUntil: null,
        pendingSeats: null,
        changeAt: null,
        cancelAt: null,
        providerReference: "pending",
      },
      operations: [
        {
          id: operationId,
          kind: "checkout",
          state: "accepted",
          transactionId: "txn_delayed",
          seats: 2,
          interval: "month",
          createdAt: "2026-11-02T00:00:00Z",
        },
      ],
    });
    expect(screen.getByText("txn_delayed")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Resume sandbox checkout" })).toBeEnabled();
    expect(initialize).not.toHaveBeenCalled();
  });
  it("disables immediate increases without requesting a preview or charge", () => {
    const agreement = {
      status: "active",
      seats: 2,
      interval: "month" as const,
      paidUntil: "2099-01-01T00:00:00Z",
      recoveryUntil: null,
      pendingSeats: null,
      changeAt: null,
      cancelAt: null,
      providerReference: "sub_fixture",
    };
    const { onPreview, onSeats } = show({ ...data, agreement });
    fireEvent.change(screen.getByLabelText("Sandbox seat quantity"), { target: { value: "3" } });
    expect(screen.getByRole("button", { name: "Request seat change" })).toBeDisabled();
    expect(screen.getByText(/Immediate seat increases are disabled/)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Confirm sandbox increase" }),
    ).not.toBeInTheDocument();
    expect(onPreview).not.toHaveBeenCalled();
    expect(onSeats).not.toHaveBeenCalled();
  });
  it("rejects a programmatically submitted increase even if the disabled button is bypassed", () => {
    const agreement = {
      status: "active",
      seats: 2,
      interval: "month" as const,
      paidUntil: "2099-01-01T00:00:00Z",
      recoveryUntil: null,
      pendingSeats: null,
      changeAt: null,
      cancelAt: null,
      providerReference: "sub_fixture",
    };
    const { onPreview, onSeats, onCheckout } = show({ ...data, agreement });
    fireEvent.change(screen.getByLabelText("Sandbox seat quantity"), { target: { value: "3" } });
    fireEvent.submit(screen.getByRole("button", { name: "Request seat change" }).closest("form")!);
    expect(screen.getByRole("alert")).toHaveTextContent("Immediate seat increases are disabled");
    expect(onPreview).not.toHaveBeenCalled();
    expect(onSeats).not.toHaveBeenCalled();
    expect(onCheckout).not.toHaveBeenCalled();
    expect(initialize).not.toHaveBeenCalled();
  });
  it("shows recovery only during the authorised owner's recovery window and reports MFA denial", async () => {
    const agreement = {
      status: "past_due",
      seats: 2,
      interval: "month" as const,
      paidUntil: "2020-01-01T00:00:00Z",
      recoveryUntil: "2099-01-01T00:00:00Z",
      pendingSeats: null,
      changeAt: null,
      cancelAt: null,
      providerReference: "sub_fixture",
    };
    const { onRecovery } = show({ ...data, agreement });
    fireEvent.click(screen.getByRole("button", { name: "Update payment method in sandbox" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Recent MFA required");
    expect(onRecovery).toHaveBeenCalledWith({ expectedVersion: 4, requestId: expect.any(String) });
    cleanup();
    show({ ...data, agreement, canManage: false });
    expect(
      screen.queryByRole("button", { name: "Update payment method in sandbox" }),
    ).not.toBeInTheDocument();
    cleanup();
    show({ ...data, agreement: { ...agreement, recoveryUntil: "2020-01-01T00:00:00Z" } });
    expect(
      screen.queryByRole("button", { name: "Update payment method in sandbox" }),
    ).not.toBeInTheDocument();
  });
  it("rejects a recovery redirect outside the sandbox provider origin", async () => {
    const agreement = {
      status: "past_due",
      seats: 2,
      interval: "month" as const,
      paidUntil: "2020-01-01T00:00:00Z",
      recoveryUntil: "2099-01-01T00:00:00Z",
      pendingSeats: null,
      changeAt: null,
      cancelAt: null,
      providerReference: "sub_fixture",
    };
    const before = window.location.href;
    render(
      <SandboxBilling
        data={{ ...data, agreement }}
        onCheckout={vi.fn()}
        onSeats={vi.fn()}
        onCancel={vi.fn()}
        onRefresh={vi.fn()}
        onPreview={vi.fn()}
        onRecovery={vi.fn().mockResolvedValue({ url: "https://evil.example/portal" })}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Update payment method in sandbox" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "sandbox payment portal is unavailable",
    );
    expect(window.location.href).toBe(before);
  });
});
