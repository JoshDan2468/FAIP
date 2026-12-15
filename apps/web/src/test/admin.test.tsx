import type { ComponentType, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type {
  AdminAccess,
  InternalModelDemoBaseline,
  InternalModelDemoResponse,
} from "@faip/contracts";
const mocks = vi.hoisted(() => ({
  session: vi.fn(),
  access: vi.fn(),
  invalidate: vi.fn(),
  navigate: vi.fn(),
  runDemo: vi.fn(),
}));
vi.mock("@/lib/session", () => ({ getServerSession: mocks.session }));
vi.mock("@/lib/admin", () => ({
  getServerAdminAccess: mocks.access,
  runServerAdminModelDemo: mocks.runDemo,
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
    Outlet: () => <p>Protected report outlet</p>,
    useLocation: () => "/admin",
    useRouter: () => ({
      invalidate: mocks.invalidate,
      navigate: mocks.navigate,
      options: { context: { queryClient: { clear: vi.fn() } } },
    }),
  };
});
import { Route as AdminRoute } from "@/routes/admin";
import {
  AuditDirectory,
  DirectoryFilters,
  HealthReport,
  OverviewReport,
  Pagination,
  ReportError,
  UnavailableReport,
  UserDirectory,
} from "@/components/admin/AdminReports";
import { ModelDemonstration } from "@/components/admin/ModelDemonstration";
import { createInternalModelDemoPdf } from "@/lib/internal-model-demo-pdf";
const time = "2026-11-01T12:00:00.000Z";
const id = "00000000-0000-4000-8000-000000000001";
const user = { id, email: "operator@faip.example", displayName: "Operator" };
const access: AdminAccess = {
  platformAdministrator: true,
  capabilities: ["reporting.read"],
  mfaImplemented: true,
  mutationsEnabled: false,
};
const search = {
  page: 3,
  size: 25,
  q: "",
  status: "all",
  sort: "createdAt",
  direction: "desc",
  verified: "all",
  action: "",
  scope: "all",
  organisationId: "",
} as const;
const baseline: InternalModelDemoBaseline = {
  modelVersion: "legacy-v2.1-6dd24a11d145",
  inputSha256: "3376a07a8c52e570c8e925477609acb8531e8a316e48e8a4283e0a0cb0a60044",
  inputs: {
    T_inlet: 40,
    P_inlet: 220,
    Q_gas: 55,
    Q_oil: 8000,
    Q_water: 6500,
    D_pipe: 0.2,
    T_seawater: 4,
    gas_gravity: 0.74,
    oil_API: 31,
    salinity: 1,
    H2S: 0.03,
    CO2: 2.5,
    wax_content: 4,
    asphaltene_index: 1.2,
    insulation: 0,
    chemical_injection: 0,
    age_days: 1500,
    shutdown_time: 48,
  },
};
const demoResult: InternalModelDemoResponse = {
  demoOnly: true,
  scientificStatus: "unvalidated",
  executedAt: time,
  modelVersion: baseline.modelVersion,
  inputSha256: baseline.inputSha256,
  inputs: baseline.inputs,
  prediction: {
    classification: 1,
    severity: 0.2049,
    risk_level: "MEDIUM",
    physics: { max_subcooling: 24, hydrate_flag: true },
    transient: {
      time: Array.from({ length: 100 }, (_, index) => index),
      temperature_profile: Array.from({ length: 100 }, (_, index) => 20 - index * 0.1),
      hydrate_equilibrium: 28,
      max_subcooling: 24,
      min_temperature: 4,
    },
  },
};
beforeEach(() => {
  vi.clearAllMocks();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
describe("platform control room", () => {
  it("redirects unauthenticated visitors before requesting platform access", async () => {
    mocks.session.mockResolvedValue(null);
    const guard = AdminRoute.options.beforeLoad as () => Promise<unknown>;
    await expect(guard()).rejects.toBeDefined();
    expect(mocks.access).not.toHaveBeenCalled();
  });
  it("denies ordinary or organisation administrators when the backend denies a platform grant", async () => {
    mocks.session.mockResolvedValue({ ...user, role: "admin" });
    mocks.access.mockRejectedValue(new Error("Platform access required"));
    const guard = AdminRoute.options.beforeLoad as () => Promise<unknown>;
    await expect(guard()).rejects.toThrow("Platform access required");
  });
  it("requires an explicit reporting capability and keeps mutation gating disabled", async () => {
    mocks.session.mockResolvedValue(user);
    mocks.access.mockResolvedValue({ ...access, capabilities: [] });
    const guard = AdminRoute.options.beforeLoad as () => Promise<unknown>;
    await expect(guard()).rejects.toThrow("reporting permission");
    mocks.access.mockResolvedValue(access);
    await expect(guard()).resolves.toEqual({ user, access });
  });
  it("renders a collapsible administration navigation only inside its protected shell", () => {
    vi.spyOn(AdminRoute, "useRouteContext").mockReturnValue({ user, access } as never);
    const Component = AdminRoute.options.component as ComponentType;
    render(<Component />);
    expect(screen.getByRole("navigation", { name: "Platform administration" })).toBeInTheDocument();
    const toggle = screen.getByRole("button", { name: "Open administration navigation" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(toggle);
    expect(screen.getByRole("button", { name: "Close administration navigation" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    expect(screen.getByRole("link", { name: "Audit Logs" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /suspend|delete|grant/i })).not.toBeInTheDocument();
  });
  it("uses supplied overview aggregates and shows an honest empty recent-activity state", () => {
    render(
      <OverviewReport
        data={{
          asOf: time,
          windowStart: "2026-10-02T12:00:00.000Z",
          totalUsers: 14,
          verifiedUsers: 9,
          totalOrganisations: 5,
          activeOrganisations: 4,
          memberships: 21,
          activeMemberships: 18,
          newRegistrations: 3,
          recentActivity: [],
        }}
      />,
    );
    expect(screen.getByText("14")).toBeInTheDocument();
    expect(screen.getByText("9")).toBeInTheDocument();
    expect(screen.getByText(/No recorded organisation activity/)).toBeInTheDocument();
    expect(
      screen.getByText(/remain disabled until their separate authorisation/),
    ).toBeInTheDocument();
  });
  it("shows directory empty state without inventing user rows", () => {
    render(<UserDirectory data={{ asOf: time, page: 1, size: 25, total: 0, items: [] }} />);
    expect(screen.getByText("No users match these filters")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });
  it("applies directory filters with paging reset and validated field choices", () => {
    const onApply = vi.fn();
    render(<DirectoryFilters kind="users" search={search} onApply={onApply} />);
    fireEvent.change(screen.getByRole("textbox", { name: "Search users" }), {
      target: { value: "pipeline" },
    });
    fireEvent.change(screen.getByLabelText("Verification"), { target: { value: "yes" } });
    fireEvent.submit(screen.getByRole("button", { name: "Apply filters" }).closest("form")!);
    expect(onApply).toHaveBeenCalledWith(
      expect.objectContaining({ q: "pipeline", verified: "yes", page: 1 }),
    );
  });
  it("bounds pagination and requests the next server page", () => {
    const onPage = vi.fn();
    const result = render(
      <Pagination data={{ asOf: time, page: 1, size: 25, total: 60 }} onPage={onPage} />,
    );
    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(onPage).toHaveBeenCalledWith(2);
    result.rerender(
      <Pagination data={{ asOf: time, page: 3, size: 25, total: 60 }} onPage={onPage} />,
    );
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
  });
  it("renders minimal audit identifiers and excludes arbitrary metadata", () => {
    const data = {
      asOf: time,
      page: 1,
      size: 25,
      total: 1,
      items: [
        {
          id,
          action: "organisation.created",
          scope: "organisation" as const,
          actorUserId: id,
          organisationId: id,
          targetType: "organisation",
          targetId: id,
          occurredAt: time,
          requestId: null,
          metadata: { token: "must-not-display" },
        },
      ],
    };
    render(<AuditDirectory data={data} />);
    expect(screen.getByText("organisation.created")).toBeInTheDocument();
    expect(screen.getByText("Not recorded")).toBeInTheDocument();
    expect(screen.queryByText("must-not-display")).not.toBeInTheDocument();
  });
  it.each(["subscriptions", "usage", "settings"] as const)(
    "shows an honest disabled source for %s",
    (section) => {
      render(<UnavailableReport section={section} />);
      expect(screen.queryByRole("table")).not.toBeInTheDocument();
      expect(screen.queryByRole("button")).not.toBeInTheDocument();
    },
  );
  it("reviews the exact server baseline and keeps execution disabled when the server flag is off", () => {
    render(<ModelDemonstration enabled={false} baseline={baseline} />);
    expect(screen.getByRole("heading", { name: "Model Demonstration" })).toBeInTheDocument();
    expect(screen.getByText(new RegExp(baseline.inputSha256))).toBeInTheDocument();
    expect(Object.keys(baseline.inputs)).toHaveLength(18);
    expect(screen.getByText("40")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Run Demonstration" })).toBeDisabled();
    expect(screen.getByText(/blocked in production/i)).toBeInTheDocument();
  });
  it("renders actual model fields and the returned transient arrays", async () => {
    mocks.runDemo.mockResolvedValue(demoResult);
    render(<ModelDemonstration enabled baseline={baseline} />);
    fireEvent.click(screen.getByRole("button", { name: "Run Demonstration" }));
    expect(await screen.findByText("Actual model response received")).toBeInTheDocument();
    expect(screen.getByText("0.2049")).toBeInTheDocument();
    expect(screen.getByText("MEDIUM")).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: /returned model temperature profile/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/not a percentage or probability/i)).toBeInTheDocument();
    expect(screen.queryByText(/increase chemical inhibition/i)).not.toBeInTheDocument();
  });
  it("creates an internal report containing the fixed inputs, actual baseline outputs and limitation", async () => {
    const bytes = await createInternalModelDemoPdf(demoResult);
    const pdf = new TextDecoder().decode(bytes);
    expect(pdf.startsWith("%PDF-")).toBe(true);
    expect(pdf).toContain("FAIP Internal Model Demonstration");
    expect(pdf).toContain("INTERNAL DEMONSTRATION ONLY");
    expect(pdf).toContain("T_inlet");
    expect(pdf).toContain("0.2049");
    expect(pdf).toContain("not a percentage");
  });
  it("does not fabricate errors or monitoring when only live health is available", () => {
    render(
      <HealthReport
        data={{
          asOf: time,
          api: "ok",
          database: "ok",
          applicationVersion: "0.1.0",
          monitoring: "not_configured",
          recentErrorCount: null,
          mfaImplemented: true,
          mutationsEnabled: false,
        }}
      />,
    );
    expect(screen.getByText("Unavailable · telemetry not configured")).toBeInTheDocument();
    expect(screen.getByText("0.1.0")).toBeInTheDocument();
  });
  it("supports retry after a safe error", () => {
    const retry = vi.fn();
    render(<ReportError retry={retry} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Reporting unavailable");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalledOnce();
  });
});
