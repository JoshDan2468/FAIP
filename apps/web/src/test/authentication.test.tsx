import { ProfessionalProfileForm } from "@/components/auth/ProfessionalProfileForm";
import { Route as SignupRoute } from "@/routes/signup";
import { Route as VerificationRoute } from "@/routes/verify-email";
import type { ComponentType, ReactNode } from "react";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  invalidate: vi.fn(),
  clear: vi.fn(),
  session: vi.fn(),
  workspaces: vi.fn(),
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
vi.mock("@/lib/workspaces", () => ({ getServerOrganisations: mocks.workspaces }));
vi.mock("@/lib/session", () => ({ getServerSession: mocks.session }));
import { Route as LoginRoute } from "@/routes/login";
import { Route as AppRoute } from "@/routes/app";
import { Route as RecoveryRoute } from "@/routes/forgot-password";
import { Route as ResetRoute } from "@/routes/reset-password";
import { Route as InvitationRoute } from "@/routes/accept-invitation";
import { Route as OnboardingRoute } from "@/routes/onboarding";
import { redirectAuthenticatedUser } from "@/lib/auth-routing";
import * as authClient from "@/lib/auth-client";
import { signUp } from "@/lib/auth-client";
beforeEach(() => {
  vi.clearAllMocks();
  mocks.navigate.mockResolvedValue(undefined);
  mocks.invalidate.mockResolvedValue(undefined);
  mocks.workspaces.mockResolvedValue({ items: [], nextCursor: null });
  window.history.replaceState({}, "", "/");
});
afterEach(() => {
  cleanup();
  sessionStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
function loginForm() {
  const Component = LoginRoute.options.component as ComponentType;
  render(<Component />);
  fireEvent.change(screen.getByLabelText("Email address"), {
    target: { value: "engineer@faip.example" },
  });
  fireEvent.change(screen.getByLabelText("Password"), {
    target: { value: "A-safe-password-123!" },
  });
}
describe("real authentication frontend", () => {
  it("resumes authenticated users from public account screens", async () => {
    mocks.session.mockResolvedValue(null);
    await expect(redirectAuthenticatedUser()).resolves.toBeUndefined();
    for (const required of [true, false]) {
      mocks.session.mockResolvedValue({ registration: { required } });
      await expect(redirectAuthenticatedUser()).rejects.toMatchObject({
        options: { to: required ? "/onboarding" : "/app" },
      });
    }
  });
  it("allows explicit password reauthentication without silently returning an existing session", async () => {
    const before = LoginRoute.options.beforeLoad as (context: {
      search: { reauthenticate?: boolean };
    }) => Promise<unknown> | undefined;
    mocks.session.mockResolvedValue({ registration: { required: false } });
    expect(before({ search: { reauthenticate: true } })).toBeUndefined();
    expect(mocks.session).not.toHaveBeenCalled();
    await expect(before({ search: {} })).rejects.toMatchObject({ options: { to: "/app" } });
  });
  it("seals an invitation before sign in and accepts it from the pending cookie", async () => {
    const organisationId = "00000000-0000-4000-8000-000000000001";
    const token = "a".repeat(43);
    vi.spyOn(InvitationRoute, "useRouteContext").mockReturnValue({ user: null } as never);
    vi.spyOn(InvitationRoute, "useSearch").mockReturnValue({ organisationId });
    window.history.replaceState(
      {},
      "",
      `/accept-invitation?organisationId=${organisationId}#token=${token}`,
    );
    const fetcher = vi.fn().mockResolvedValue(Response.json({ pending: true, organisationId }));
    vi.stubGlobal("fetch", fetcher);
    const Component = InvitationRoute.options.component as ComponentType;
    render(
      <StrictMode>
        <Component />
      </StrictMode>,
    );
    expect(await screen.findByRole("link", { name: "Sign in" })).toBeInTheDocument();
    expect(window.location.hash).toBe("");
    expect(fetcher).toHaveBeenCalledWith(
      "/api/v1/invitations/pending",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ organisationId, token }),
        credentials: "include",
      }),
    );
    expect(vi.spyOn(Storage.prototype, "setItem")).not.toHaveBeenCalled();
  });
  it("accepts a sealed invitation only after verified sign in", async () => {
    const organisationId = "00000000-0000-4000-8000-000000000001";
    vi.spyOn(InvitationRoute, "useRouteContext").mockReturnValue({
      user: {
        email: "invited@faip.example",
        registration: { required: false, projectId: null },
      },
    } as never);
    vi.spyOn(InvitationRoute, "useSearch").mockReturnValue({ organisationId: "" });
    window.history.replaceState({}, "", "/accept-invitation");
    const fetcher = vi.fn(async (url: string) =>
      Response.json(
        url.endsWith("/accept") ? { organisationId } : { pending: true, organisationId },
      ),
    );
    vi.stubGlobal("fetch", fetcher);
    const Component = InvitationRoute.options.component as ComponentType;
    render(<Component />);
    fireEvent.click(await screen.findByRole("button", { name: "Accept invitation" }));
    await waitFor(() =>
      expect(mocks.navigate).toHaveBeenCalledWith({
        to: "/app/workspaces/$organisationId",
        params: { organisationId },
      }),
    );
    expect(fetcher.mock.calls.map(([url]) => url)).toEqual([
      "/api/v1/invitations/pending",
      "/api/v1/invitations/pending/accept",
    ]);
  });
  it("updates password guidance and confirmation feedback while typing in recovery", async () => {
    window.history.replaceState({}, "", "/reset-password?token=test-reset-link");
    const Component = ResetRoute.options.component as ComponentType;
    render(<Component />);
    const password = await screen.findByLabelText("New password");
    const confirm = screen.getByLabelText("Confirm password");
    fireEvent.change(password, { target: { value: "short" } });
    expect(screen.getByText(/7 more characters required/)).toBeInTheDocument();
    fireEvent.change(password, { target: { value: "Long-safe-password-123!" } });
    expect(screen.getByText(/Longer and varied/)).toBeInTheDocument();
    fireEvent.change(confirm, { target: { value: "different" } });
    expect(confirm).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText("Passwords do not match.")).toBeInTheDocument();
    fireEvent.change(confirm, { target: { value: "Long-safe-password-123!" } });
    expect(confirm).toHaveAttribute("aria-invalid", "false");
    expect(screen.queryByText("Passwords do not match.")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Show new password" }));
    expect(password).toHaveAttribute("type", "text");
    expect(confirm).toHaveAttribute("type", "password");
    fireEvent.click(screen.getByRole("button", { name: "Show confirm password" }));
    expect(confirm).toHaveAttribute("type", "text");
  });
  it.each([
    { kind: "network", expected: "Unable to connect. Please try again." },
    {
      kind: "server",
      expected: "This service is temporarily unavailable. Please try again shortly.",
    },
    {
      kind: "token",
      expected: "The link is invalid, expired or already used. Request a new recovery link.",
    },
  ])("reports a $kind reset failure accurately", async ({ kind, expected }) => {
    window.history.replaceState({}, "", "/reset-password?token=test-reset-link");
    const fetcher = vi.fn();
    if (kind === "network") fetcher.mockRejectedValue(new Error("private network detail"));
    else if (kind === "server")
      fetcher.mockResolvedValue(Response.json({ code: "AUTH_UNAVAILABLE" }, { status: 503 }));
    else fetcher.mockResolvedValue(Response.json({ code: "INVALID_TOKEN" }, { status: 400 }));
    vi.stubGlobal("fetch", fetcher);
    const Component = ResetRoute.options.component as ComponentType;
    render(<Component />);
    fireEvent.change(await screen.findByLabelText("New password"), {
      target: { value: "New-safe-password-123!" },
    });
    fireEvent.change(screen.getByLabelText("Confirm password"), {
      target: { value: "New-safe-password-123!" },
    });
    fireEvent.submit(screen.getByRole("button", { name: "Update password" }).closest("form")!);
    expect(await screen.findByRole("alert")).toHaveTextContent(expected);
    if (kind !== "token") expect(screen.queryByText(/link is invalid/)).not.toBeInTheDocument();
    expect(screen.queryByText(/private network detail/)).not.toBeInTheDocument();
  });
  it("keeps reset tokens only in memory and survives StrictMode effect replay", async () => {
    window.history.replaceState({}, "", "/reset-password?token=test-reset-link");
    const fetcher = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetcher);
    const Component = ResetRoute.options.component as ComponentType;
    render(
      <StrictMode>
        <Component />
      </StrictMode>,
    );
    expect(window.location.search).toBe("");
    fireEvent.change(screen.getByLabelText("New password"), {
      target: { value: "New-safe-password-123!" },
    });
    fireEvent.change(screen.getByLabelText("Confirm password"), {
      target: { value: "New-safe-password-123!" },
    });
    fireEvent.submit(screen.getByRole("button", { name: "Update password" }).closest("form")!);
    expect(await screen.findByText(/Password updated\. All previous sessions/)).toBeInTheDocument();
    expect(fetcher).toHaveBeenCalledWith(
      "/api/auth/reset-password",
      expect.objectContaining({
        body: JSON.stringify({ token: "test-reset-link", newPassword: "New-safe-password-123!" }),
      }),
    );
  });
  it("shows pending state, uses cookie requests, clears private cache and redirects after login", async () => {
    let complete!: (value: Response) => void;
    const fetcher = vi.fn((url: string) =>
      url === "/api/v1/invitations/pending"
        ? Promise.resolve(Response.json({ pending: false }))
        : new Promise<Response>((resolve) => {
            complete = resolve;
          }),
    );
    vi.stubGlobal("fetch", fetcher);
    const stored = vi.spyOn(Storage.prototype, "setItem");
    loginForm();
    fireEvent.submit(screen.getByRole("button", { name: "Sign In" }).closest("form")!);
    expect(screen.getByRole("button", { name: "Signing in…" })).toBeDisabled();
    complete(new Response("{}", { status: 200 }));
    await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith({ to: "/app" }));
    expect(fetcher).toHaveBeenCalledWith(
      "/api/auth/sign-in/email",
      expect.objectContaining({ credentials: "include", method: "POST" }),
    );
    expect(mocks.clear).toHaveBeenCalled();
    expect(stored).not.toHaveBeenCalled();
    stored.mockRestore();
  });
  it("shows safe invalid-password feedback and does not redirect", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          new Response(JSON.stringify({ code: "INVALID_EMAIL_OR_PASSWORD" }), { status: 401 }),
        ),
    );
    loginForm();
    fireEvent.submit(screen.getByRole("button", { name: "Sign In" }).closest("form")!);
    expect(await screen.findByText("Email or password is incorrect.")).toBeInTheDocument();
    expect(mocks.navigate).not.toHaveBeenCalled();
    expect(screen.queryByText("Continue with the demonstration account")).not.toBeInTheDocument();
  });
  it("requires a server session for the protected app route", async () => {
    mocks.session.mockResolvedValue(null);
    const before = AppRoute.options.beforeLoad as () => Promise<unknown>;
    await expect(before()).rejects.toBeDefined();
    const user = {
      id: "00000000-0000-4000-8000-000000000001",
      displayName: "Engineer",
      registration: { required: false },
    };
    mocks.session.mockResolvedValue(user);
    await expect(before()).resolves.toEqual({ user });
    mocks.session.mockResolvedValue({ ...user, registration: { required: true } });
    await expect(before()).rejects.toBeDefined();
  });
  it("validates signup before sending and never activates a local session", async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetcher);
    await expect(
      signUp({
        privacyAccepted: true,
        firstName: "A",
        lastName: "B",
        email: "a@faip.example",
        password: "short",
        persona: "researcher",
      }),
    ).rejects.toThrow();
    expect(fetcher).not.toHaveBeenCalled();
    await signUp({
      privacyAccepted: true,
      firstName: "A",
      lastName: "B",
      email: "a@faip.example",
      password: "Long-safe-password-123!",
      persona: "researcher",
    });
    expect(fetcher).toHaveBeenCalledWith(
      "/api/auth/sign-up/email",
      expect.objectContaining({ credentials: "include" }),
    );
  });
  it("registers account credentials and defers engineering details until verified sign-in", async () => {
    const fetcher = vi.fn().mockResolvedValue(Response.json({ pending: false }));
    vi.stubGlobal("fetch", fetcher);
    vi.spyOn(SignupRoute, "useNavigate").mockReturnValue(mocks.navigate);
    const Component = SignupRoute.options.component as ComponentType;
    render(<Component />);
    fireEvent.click(
      await screen.findByRole("button", { name: /Individual\s+Manage your own pipeline work/ }),
    );
    fireEvent.change(screen.getByLabelText("Full name"), {
      target: { value: " Ada N. Engineer " },
    });
    fireEvent.change(screen.getByLabelText("Email address"), {
      target: { value: "Ada@faip.example" },
    });
    expect(screen.queryByLabelText("Engineering discipline")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("First project name")).not.toBeInTheDocument();
    const password = screen.getByLabelText("Password");
    expect(password).toHaveAttribute("autocomplete", "new-password");
    expect(password).toHaveAttribute("minlength", "12");
    fireEvent.change(password, { target: { value: "Long-safe-password-123!" } });
    fireEvent.change(screen.getByLabelText("Confirm password"), {
      target: { value: "Long-safe-password-123!" },
    });
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.submit(screen.getByRole("button", { name: "Register" }).closest("form")!);
    await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith({ to: "/verify-email" }));
    expect(fetcher).toHaveBeenCalledTimes(2);
    const [path, options] = fetcher.mock.calls[1]!;
    expect(path).toBe("/api/auth/sign-up/email");
    expect(JSON.parse(options.body)).toEqual({
      name: "Ada N. Engineer",
      email: "ada@faip.example",
      password: "Long-safe-password-123!",
      privacyAccepted: true,
      persona: "individual-engineer",
      onboardingKind: "individual",
      callbackURL: window.location.origin + "/verify-email",
    });
  });
  it("keeps account type selection usable when invitation lookup is unavailable", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("API unavailable")));
    const Component = SignupRoute.options.component as ComponentType;
    render(<Component />);

    expect(
      await screen.findByRole("heading", { name: "Choose a personal or team account" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Invite check unavailable. Continue; the server will verify invitations.",
    );
    expect(
      screen.getByRole("button", { name: /Individual\s+Manage your own pipeline work/ }),
    ).toBeEnabled();
  });
  it("shows sign-in and recovery actions for an existing email without navigating to verification", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ pending: false }))
      .mockResolvedValueOnce(
        Response.json({ error: { code: "EMAIL_ALREADY_REGISTERED" } }, { status: 409 }),
      );
    vi.stubGlobal("fetch", fetcher);
    vi.spyOn(SignupRoute, "useNavigate").mockReturnValue(mocks.navigate);
    const Component = SignupRoute.options.component as ComponentType;
    render(<Component />);
    fireEvent.click(
      await screen.findByRole("button", { name: /Individual\s+Manage your own pipeline work/ }),
    );
    fireEvent.change(screen.getByLabelText("Full name"), {
      target: { value: "Existing Engineer" },
    });
    fireEvent.change(screen.getByLabelText("Email address"), {
      target: { value: "existing@faip.example" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "Long-safe-password-123!" },
    });
    fireEvent.change(screen.getByLabelText("Confirm password"), {
      target: { value: "Long-safe-password-123!" },
    });
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.submit(screen.getByRole("button", { name: "Register" }).closest("form")!);
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("An account with this email already exists.");
    expect(alert.querySelector('a[href="/login"]')).toBeInTheDocument();
    expect(alert.querySelector('a[href="/forgot-password"]')).toBeInTheDocument();
    expect(mocks.navigate).not.toHaveBeenCalled();
  });
  it("allows a direct verification resend request", async () => {
    const fetcher = vi.fn().mockResolvedValue(Response.json({ status: true }));
    vi.stubGlobal("fetch", fetcher);
    vi.spyOn(VerificationRoute, "useNavigate").mockReturnValue(mocks.navigate);
    const Component = VerificationRoute.options.component as ComponentType;
    render(<Component />);
    fireEvent.change(screen.getByLabelText("Email address"), {
      target: { value: "Ada@faip.example" },
    });
    const requestCode = screen.getByRole("button", { name: "Request code" });
    const submit = new Event("submit", { bubbles: true, cancelable: true });
    Object.defineProperty(submit, "submitter", { value: requestCode });
    fireEvent(requestCode.closest("form")!, submit);
    expect(await screen.findByText(/Code requested/)).toBeInTheDocument();
    expect(fetcher).toHaveBeenCalledWith(
      "/api/auth/send-verification-email",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          email: "ada@faip.example",
        }),
      }),
    );
  });
  it("verifies a registered address with only the emailed code and reads nested errors", async () => {
    sessionStorage.setItem("faip.verificationEmail", "ada@faip.example");
    vi.spyOn(VerificationRoute, "useNavigate").mockReturnValue(mocks.navigate);
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({ error: { code: "EMAIL_CODE_EXPIRED" } }, { status: 400 }),
      )
      .mockResolvedValueOnce(Response.json({ status: true }));
    vi.stubGlobal("fetch", fetcher);
    const Component = VerificationRoute.options.component as ComponentType;
    render(<Component />);
    const code = await screen.findByLabelText("Six digit code");
    expect(screen.queryByLabelText(/password/i)).not.toBeInTheDocument();
    fireEvent.change(code, { target: { value: "000042" } });
    fireEvent.click(screen.getByRole("button", { name: "Verify email" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("This verification code expired");
    expect(JSON.parse(fetcher.mock.calls[0]![1].body)).toEqual({
      email: "ada@faip.example",
      code: "000042",
    });
    fireEvent.click(screen.getByRole("button", { name: "Verify email" }));
    expect(await screen.findByRole("heading", { name: "Email verified" })).toBeInTheDocument();
    await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith({ to: "/login" }), {
      timeout: 3_000,
    });
  });
  it("clears the verification loading state after timeout and guides sign-in recovery", async () => {
    sessionStorage.setItem("faip.verificationEmail", "ada@faip.example");
    const request = vi
      .spyOn(authClient, "authRequest")
      .mockRejectedValue(
        new authClient.AuthenticationError(
          "The verification request timed out. It may already have completed. Try signing in first; if sign-in says your email is unverified, return here and request a new code.",
          "REQUEST_TIMEOUT",
        ),
      );
    const Component = VerificationRoute.options.component as ComponentType;
    render(<Component />);
    fireEvent.change(screen.getByLabelText("Six digit code"), { target: { value: "000042" } });
    fireEvent.click(screen.getByRole("button", { name: "Verify email" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /may already have completed.*Try signing in first/i,
    );
    expect(screen.getByRole("button", { name: "Verify email" })).toBeEnabled();
    expect(screen.getByRole("link", { name: "Sign in" })).toBeInTheDocument();
    expect(request).toHaveBeenCalledOnce();
  });
  it("saves a draft profile then completes it after verified sign in", async () => {
    const initial = {
      fullName: "Ada Engineer",
      jobTitle: "",
      discipline: "",
      country: "",
      experienceRange: "",
      intendedUse: "",
      companyName: "",
      professionalMembership: "",
      version: 1,
      required: true,
      completedAt: null,
    } as const;
    vi.spyOn(OnboardingRoute, "useRouteContext").mockReturnValue({
      user: {
        displayName: "Ada Engineer",
        email: "ada@faip.example",
      },
    } as never);
    vi.spyOn(OnboardingRoute, "useLoaderData").mockReturnValue({ items: [], nextCursor: null });
    const fetcher = vi.fn(async (url: string, options?: RequestInit) => {
      if (url === "/api/v1/me/profile" && options?.method === "GET") return Response.json(initial);
      if (url === "/api/v1/invitations/pending") return Response.json({ pending: false });
      if (url === "/api/v1/me/profile" && options?.method === "PATCH") {
        const { expectedVersion: _expectedVersion, ...changes } = JSON.parse(String(options.body));
        return Response.json({ ...initial, ...changes, version: 2 });
      }
      if (url === "/api/v1/me/profile/complete")
        return Response.json({
          ...initial,
          fullName: "Ada Engineer",
          jobTitle: "Engineer",
          discipline: "Pipeline Engineering",
          country: "Nigeria",
          intendedUse: "engineering",
          version: 2,
          required: false,
          completedAt: "2026-11-10T00:00:00.000Z",
        });
      throw new Error(`Unexpected request: ${url}`);
    });
    vi.stubGlobal("fetch", fetcher);
    render(<ProfessionalProfileForm initial={initial} />);
    expect(screen.getByLabelText(/Professional title/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Profile saved");
    expect(
      JSON.parse(
        String(
          fetcher.mock.calls.find(
            ([url, options]) => url === "/api/v1/me/profile" && options?.method === "PATCH",
          )?.[1]?.body,
        ),
      ),
    ).toMatchObject({ expectedVersion: 1 });
    fireEvent.change(screen.getByLabelText(/Professional title/), {
      target: { value: "Engineer" },
    });
    fireEvent.change(screen.getByLabelText(/Engineering discipline/), {
      target: { value: "Pipeline Engineering" },
    });
    fireEvent.change(screen.getByLabelText(/Country/), { target: { value: "Nigeria" } });
    fireEvent.change(screen.getByLabelText(/Intended use/), { target: { value: "engineering" } });
    fireEvent.submit(
      screen.getByRole("button", { name: /Continue to workspace/ }).closest("form")!,
    );
    await waitFor(() =>
      expect(fetcher.mock.calls.some(([url]) => url === "/api/v1/me/profile/complete")).toBe(true),
    );
    expect(fetcher.mock.calls.some(([url]) => url === "/api/v1/me/profile/complete")).toBe(true);
  });
  it("automatically opens a provisioned personal workspace without a repeated choice", async () => {
    const id = "00000000-0000-4000-8000-000000000001";
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockImplementation(async () =>
          Response.json({ accountType: "individual", pendingInvitation: false, workspaceId: id }),
        ),
    );
    const Component = OnboardingRoute.options.component as ComponentType;
    render(
      <StrictMode>
        <Component />
      </StrictMode>,
    );
    await waitFor(() =>
      expect(mocks.navigate).toHaveBeenCalledWith({
        to: "/app/workspaces/$organisationId",
        params: { organisationId: id },
      }),
    );
    expect(screen.queryByText("Choose your workspace")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Professional title")).not.toBeInTheDocument();
  });
  it("resumes invitation review without unrelated workspace creation", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(
        Response.json({ accountType: "invitation", pendingInvitation: true, workspaceId: null }),
      );
    vi.stubGlobal("fetch", fetcher);
    const Component = OnboardingRoute.options.component as ComponentType;
    render(<Component />);
    await waitFor(() =>
      expect(mocks.navigate).toHaveBeenCalledWith({
        to: "/accept-invitation",
        search: { organisationId: "" },
      }),
    );
    expect(fetcher).not.toHaveBeenCalledWith("/api/v1/workspaces", expect.anything());
  });
  it("creates a company workspace from validated details and opens that workspace", async () => {
    const organisationId = "00000000-0000-4000-8000-000000000001";
    vi.spyOn(OnboardingRoute, "useRouteContext").mockReturnValue({
      user: {
        displayName: "Ada Engineer",
        email: "ada@faip.example",
      },
    } as never);
    vi.spyOn(OnboardingRoute, "useLoaderData").mockReturnValue({ items: [], nextCursor: null });
    const fetcher = vi.fn(async (url: string) => {
      if (url === "/api/v1/invitations/setup")
        return Response.json({
          accountType: "company",
          pendingInvitation: false,
          workspaceId: null,
        });
      if (url === "/api/v1/me/profile")
        return Response.json({
          fullName: "Ada Engineer",
          jobTitle: "Engineer",
          discipline: "Pipeline Engineering",
          country: "Nigeria",
          experienceRange: "",
          intendedUse: "engineering",
          companyName: "",
          professionalMembership: "",
          version: 2,
          required: false,
          completedAt: "2026-11-10T00:00:00.000Z",
        });
      if (url === "/api/v1/invitations/pending") return Response.json({ pending: false });
      if (url === "/api/v1/workspaces") return Response.json({ organisationId }, { status: 201 });
      throw new Error(`Unexpected request: ${url}`);
    });
    vi.stubGlobal("fetch", fetcher);
    const Component = OnboardingRoute.options.component as ComponentType;
    render(<Component />);
    await screen.findByRole("heading", { name: "Set up your company workspace" });
    fireEvent.change(screen.getByLabelText("Registered or trading company name"), {
      target: { value: "NorthCo" },
    });
    fireEvent.change(screen.getByLabelText("Country"), { target: { value: "Nigeria" } });
    fireEvent.change(screen.getByLabelText("Industry or business category"), {
      target: { value: "Subsea engineering" },
    });
    fireEvent.change(screen.getByLabelText("Organisation size"), { target: { value: "2-10" } });
    fireEvent.submit(screen.getByRole("button", { name: "Create workspace" }).closest("form")!);
    await waitFor(() =>
      expect(mocks.navigate).toHaveBeenCalledWith({
        to: "/app/workspaces/$organisationId",
        params: { organisationId },
      }),
    );
    expect(fetcher).toHaveBeenCalledWith(
      "/api/v1/workspaces",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          kind: "company",
          name: "NorthCo",
          country: "Nigeria",
          industry: "Subsea engineering",
          organisationSize: "2-10",
          website: "",
          registrationNumber: "",
          emailDomain: "",
        }),
      }),
    );
  });
  it("keeps signup entries and blocks mismatched passwords before sending", async () => {
    const fetcher = vi.fn().mockResolvedValue(Response.json({ pending: false }));
    vi.stubGlobal("fetch", fetcher);
    vi.spyOn(SignupRoute, "useNavigate").mockReturnValue(mocks.navigate);
    const Component = SignupRoute.options.component as ComponentType;
    render(<Component />);
    fireEvent.click(
      await screen.findByRole("button", { name: /Individual\s+Manage your own pipeline work/ }),
    );
    fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Ada Engineer" } });
    fireEvent.change(screen.getByLabelText("Email address"), {
      target: { value: "ada@faip.example" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "Long-safe-password-123!" },
    });
    fireEvent.change(screen.getByLabelText("Confirm password"), {
      target: { value: "Different-password-123!" },
    });
    expect(screen.getByText("Passwords do not match.")).toBeInTheDocument();
    expect(screen.getByLabelText("Confirm password")).toHaveAttribute("aria-invalid", "true");
    fireEvent.submit(screen.getByRole("button", { name: "Register" }).closest("form")!);
    expect(screen.getByRole("alert")).toHaveTextContent("Check the highlighted fields");
    expect(screen.getByText("Passwords do not match.")).toBeInTheDocument();
    expect(screen.getByLabelText("Full name")).toHaveValue("Ada Engineer");
    expect(screen.getByLabelText("Confirm password")).toHaveValue("Different-password-123!");
    expect(fetcher).not.toHaveBeenCalledWith("/api/auth/sign-up/email", expect.anything());
  });
  it("shows accessible inline registration errors without submitting invalid details", async () => {
    const fetcher = vi.fn().mockResolvedValue(Response.json({ pending: false }));
    vi.stubGlobal("fetch", fetcher);
    const Component = SignupRoute.options.component as ComponentType;
    render(<Component />);
    fireEvent.click(
      await screen.findByRole("button", { name: /Individual\s+Manage your own pipeline work/ }),
    );
    fireEvent.change(screen.getByLabelText("Email address"), { target: { value: "not-an-email" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "short" } });
    fireEvent.submit(screen.getByRole("button", { name: "Register" }).closest("form")!);
    expect(screen.getByLabelText("Email address")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Password")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("alert")).toHaveTextContent("Check the highlighted fields");
    expect(screen.getByText("Enter a valid email address.")).toBeInTheDocument();
    expect(screen.getByText("Use 12 to 128 characters.")).toBeInTheDocument();
    expect(fetcher).not.toHaveBeenCalledWith("/api/auth/sign-up/email", expect.anything());
  });
  it("toggles signup and login password fields independently", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(() => Promise.resolve(Response.json({ pending: false }))),
    );
    const Signup = SignupRoute.options.component as ComponentType;
    const signup = render(<Signup />);
    fireEvent.click(
      await screen.findByRole("button", { name: /Individual\s+Manage your own pipeline work/ }),
    );
    const password = screen.getByLabelText("Password");
    const confirmation = screen.getByLabelText("Confirm password");
    expect(password).toHaveAttribute("type", "password");
    expect(confirmation).toHaveAttribute("type", "password");
    fireEvent.click(screen.getByRole("button", { name: "Show password" }));
    expect(password).toHaveAttribute("type", "text");
    expect(confirmation).toHaveAttribute("type", "password");
    fireEvent.click(screen.getByRole("button", { name: "Show confirm password" }));
    expect(confirmation).toHaveAttribute("type", "text");
    fireEvent.click(screen.getByRole("button", { name: "Hide password" }));
    expect(password).toHaveAttribute("type", "password");
    signup.unmount();
    const Login = LoginRoute.options.component as ComponentType;
    render(<Login />);
    const loginPassword = screen.getByLabelText("Password");
    fireEvent.click(screen.getByRole("button", { name: "Show password" }));
    expect(loginPassword).toHaveAttribute("type", "text");
  });
  it("shows the same recovery feedback without revealing account existence", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 200 })));
    const Component = RecoveryRoute.options.component as ComponentType;
    render(<Component />);
    fireEvent.change(screen.getByLabelText("Email address"), {
      target: { value: "missing@faip.example" },
    });
    fireEvent.submit(screen.getByRole("button", { name: "Send recovery link" }).closest("form")!);
    expect(await screen.findByRole("status")).toHaveTextContent("If an account exists");
  });
});
