import type { ComponentType, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  invalidate: vi.fn(),
  clear: vi.fn(),
  session: vi.fn(),
  status: vi.fn(),
}));
vi.mock("@tanstack/react-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-router")>();
  return {
    ...actual,
    Link: ({ to, children, ...props }: { to: string; children: ReactNode }) => (
      <a href={to} {...props}>
        {children}
      </a>
    ),
    useNavigate: () => mocks.navigate,
    useRouter: () => ({
      navigate: mocks.navigate,
      invalidate: mocks.invalidate,
      options: { context: { queryClient: { clear: mocks.clear } } },
    }),
  };
});
vi.mock("@/lib/session", () => ({ getServerSession: mocks.session }));
vi.mock("@/lib/mfa", () => ({ getServerMfaStatus: mocks.status }));
import { MfaChallenge } from "@/components/auth/MfaChallenge";
import { MfaSettings } from "@/components/auth/MfaSettings";
import { Route as LoginRoute } from "@/routes/login";
import { Route as SecurityRoute } from "@/routes/security";
const disabled = { enabled: false, verifiedAt: null, platformAdministrator: true };
const enabled = { ...disabled, enabled: true };
const setup = {
  method: "totp",
  totpURI: "otpauth://totp/FAIP:test?secret=PRIVATE_SETUP_KEY&issuer=FAIP",
  backupCodes: ["private-backup-one", "private-backup-two"],
};
beforeEach(() => {
  vi.clearAllMocks();
  mocks.navigate.mockResolvedValue(undefined);
  mocks.invalidate.mockResolvedValue(undefined);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
function fillPassword(label = "Current password") {
  fireEvent.change(screen.getByLabelText(label), { target: { value: "Current-test-password!" } });
}

describe("MFA frontend", () => {
  it("routes a pending password login to the factor challenge instead of a workspace", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ twoFactorRedirect: true })));
    const Component = LoginRoute.options.component as ComponentType;
    render(<Component />);
    fireEvent.change(screen.getByLabelText("Email address"), {
      target: { value: "operator@faip.example" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "Current-test-password!" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Sign In" }));
    await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith({ to: "/two-factor" }));
    expect(screen.getByLabelText("Password")).toHaveValue("");
  });
  it("submits recovery verification without a trusted-device bypass or secret persistence", async () => {
    const fetcher = vi.fn().mockResolvedValue(Response.json({ user: { id: "operator" } }));
    const storage = vi.spyOn(Storage.prototype, "setItem");
    vi.stubGlobal("fetch", fetcher);
    const done = vi.fn().mockResolvedValue(undefined);
    render(<MfaChallenge onSuccess={done} />);
    fireEvent.click(screen.getByRole("button", { name: "Use a recovery code" }));
    fireEvent.change(screen.getByLabelText("Recovery code"), { target: { value: "saved-code" } });
    fireEvent.click(screen.getByRole("button", { name: "Verify second factor" }));
    await waitFor(() => expect(done).toHaveBeenCalled());
    expect(fetcher).toHaveBeenCalledWith(
      "/api/auth/two-factor/verify-backup-code",
      expect.objectContaining({
        body: JSON.stringify({ code: "saved-code" }),
        credentials: "include",
      }),
    );
    expect(screen.getByLabelText("Recovery code")).toHaveValue("");
    expect(storage).not.toHaveBeenCalled();
  });
  it("shows safe verification errors without accepting the factor", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          Response.json(
            { code: "INVALID_CODE", message: "sensitive internal detail" },
            { status: 401 },
          ),
        ),
    );
    const done = vi.fn();
    render(<MfaChallenge onSuccess={done} />);
    fireEvent.change(screen.getByLabelText("Authenticator code"), { target: { value: "000000" } });
    fireEvent.click(screen.getByRole("button", { name: "Verify second factor" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("was not accepted");
    expect(screen.queryByText("sensitive internal detail")).not.toBeInTheDocument();
    expect(done).not.toHaveBeenCalled();
  });
  it("keeps setup secrets in memory, requires recovery acknowledgement and erases details after TOTP confirmation", async () => {
    const storage = vi.spyOn(Storage.prototype, "setItem");
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(Response.json(setup))
      .mockResolvedValueOnce(Response.json({ user: { id: "operator" } }));
    vi.stubGlobal("fetch", fetcher);
    const refresh = vi.fn().mockResolvedValue(undefined);
    render(<MfaSettings status={disabled} refresh={refresh} signedOut={async () => {}} />);
    fillPassword();
    fireEvent.click(screen.getByRole("button", { name: "Set up authenticator" }));
    expect(await screen.findByLabelText("Authenticator setup key")).toHaveValue(
      "PRIVATE_SETUP_KEY",
    );
    expect(screen.getByText("private-backup-one")).toBeInTheDocument();
    expect(screen.queryByLabelText("Authenticator code")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("checkbox", { name: /stored these recovery codes/ }));
    expect(screen.queryByRole("button", { name: "Use a recovery code" })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Authenticator code"), { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: "Verify second factor" }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(screen.queryByLabelText("Authenticator setup key")).not.toBeInTheDocument();
    expect(screen.queryByText("private-backup-one")).not.toBeInTheDocument();
    expect(storage).not.toHaveBeenCalled();
    expect(window.location.href).not.toContain("PRIVATE_SETUP_KEY");
    expect(fetcher).toHaveBeenNthCalledWith(
      1,
      "/api/auth/two-factor/enable",
      expect.objectContaining({
        body: JSON.stringify({ password: "Current-test-password!", method: "totp" }),
      }),
    );
  });
  it("shows replacement codes once and clears the password after the request", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(Response.json({ backupCodes: ["new-private-code"], status: true })),
    );
    render(<MfaSettings status={enabled} refresh={async () => {}} signedOut={async () => {}} />);
    fillPassword();
    fireEvent.click(screen.getByRole("button", { name: "Replace recovery codes" }));
    const dialog = screen.getByRole("dialog", { name: "Replace recovery codes?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Confirm replacement" }));
    expect(await screen.findByText("new-private-code")).toBeInTheDocument();
    expect(screen.getByLabelText("Current password")).toHaveValue("");
    fireEvent.click(screen.getByRole("button", { name: "I stored these codes — hide them" }));
    expect(screen.queryByText("new-private-code")).not.toBeInTheDocument();
  });
  it("warns when a replacement response is unreadable after the server accepted it", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ status: true })));
    render(<MfaSettings status={enabled} refresh={async () => {}} signedOut={async () => {}} />);
    fillPassword();
    fireEvent.click(screen.getByRole("button", { name: "Replace recovery codes" }));
    fireEvent.click(
      within(screen.getByRole("dialog", { name: "Replace recovery codes?" })).getByRole("button", {
        name: "Confirm replacement",
      }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent("Earlier codes may no longer work");
  });
  it("requires explicit revocation acknowledgement then uses the server logout result", async () => {
    const fetcher = vi.fn().mockResolvedValue(Response.json({ status: true }));
    vi.stubGlobal("fetch", fetcher);
    const signedOut = vi.fn().mockResolvedValue(undefined);
    render(<MfaSettings status={enabled} refresh={async () => {}} signedOut={signedOut} />);
    fillPassword();
    expect(screen.getByRole("button", { name: "Disable MFA and sign out" })).toBeDisabled();
    fireEvent.click(screen.getByRole("checkbox", { name: /understand that disabling MFA/ }));
    fireEvent.click(screen.getByRole("button", { name: "Disable MFA and sign out" }));
    fireEvent.click(
      within(screen.getByRole("dialog", { name: "Disable MFA?" })).getByRole("button", {
        name: "Confirm disabling MFA",
      }),
    );
    await waitFor(() => expect(signedOut).toHaveBeenCalled());
    expect(fetcher).toHaveBeenCalledWith(
      "/api/auth/two-factor/disable",
      expect.objectContaining({ body: JSON.stringify({ password: "Current-test-password!" }) }),
    );
  });
  it("does not resubmit a consumed recovery code if the page refresh fails", async () => {
    const fetcher = vi.fn().mockResolvedValue(Response.json({ user: { id: "operator" } }));
    vi.stubGlobal("fetch", fetcher);
    render(<MfaChallenge onSuccess={vi.fn().mockRejectedValue(new Error("refresh failed"))} />);
    fireEvent.click(screen.getByRole("button", { name: "Use a recovery code" }));
    fireEvent.change(screen.getByLabelText("Recovery code"), { target: { value: "saved-code" } });
    fireEvent.click(screen.getByRole("button", { name: "Verify second factor" }));
    expect(await screen.findByRole("button", { name: "Verified" })).toBeDisabled();
    expect(fetcher).toHaveBeenCalledOnce();
  });
  it("permits a later second-factor verification after successful refresh", async () => {
    const fetcher = vi.fn().mockResolvedValue(Response.json({ user: { id: "operator" } }));
    vi.stubGlobal("fetch", fetcher);
    const done = vi.fn().mockResolvedValue(undefined);
    render(<MfaChallenge onSuccess={done} />);
    fireEvent.change(screen.getByLabelText("Authenticator code"), { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: "Verify second factor" }));
    await waitFor(() => expect(done).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Verify second factor" })).toBeEnabled(),
    );
    fireEvent.change(screen.getByLabelText("Authenticator code"), { target: { value: "654321" } });
    fireEvent.click(screen.getByRole("button", { name: "Verify second factor" }));
    await waitFor(() => expect(done).toHaveBeenCalledTimes(2));
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it("does not repeat MFA disable if sign-out navigation fails", async () => {
    const fetcher = vi.fn().mockResolvedValue(Response.json({ status: true }));
    vi.stubGlobal("fetch", fetcher);
    render(
      <MfaSettings
        status={enabled}
        refresh={async () => {}}
        signedOut={vi.fn().mockRejectedValue(new Error("navigation failed"))}
      />,
    );
    fillPassword();
    fireEvent.click(screen.getByRole("checkbox", { name: /understand that disabling MFA/ }));
    fireEvent.click(screen.getByRole("button", { name: "Disable MFA and sign out" }));
    fireEvent.click(
      within(screen.getByRole("dialog", { name: "Disable MFA?" })).getByRole("button", {
        name: "Confirm disabling MFA",
      }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent("MFA was disabled");
    expect(
      screen.queryByRole("button", { name: "Disable MFA and sign out" }),
    ).not.toBeInTheDocument();
    expect(fetcher).toHaveBeenCalledOnce();
  });
  it("denies the account security route before loading data without a verified session", async () => {
    mocks.session.mockResolvedValue(null);
    const beforeLoad = SecurityRoute.options.beforeLoad as () => Promise<unknown>;
    await expect(beforeLoad()).rejects.toBeDefined();
    expect(mocks.status).not.toHaveBeenCalled();
  });
});
