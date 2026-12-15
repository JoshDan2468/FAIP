import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QuickPredictionDraft } from "@/components/app/NewPredictionEntry";
import { workspaceRequest } from "@/lib/workspace-client";
import { modelInputSpecification } from "@faip/contracts";
vi.mock("@/lib/workspace-client", () => ({
  workspaceRequest: vi.fn(),
  WorkspaceError: class extends Error {},
}));
const org = "00000000-0000-4000-8000-000000000001",
  projectId = "00000000-0000-4000-8000-000000000002",
  assetId = "00000000-0000-4000-8000-000000000003";
const request = vi.mocked(workspaceRequest);
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
function setup() {
  request.mockImplementation(async (path) =>
    path.includes("/projects?")
      ? ({
          items: [{ id: projectId, organisationId: org, name: "Real project" }],
          nextCursor: null,
        } as never)
      : ({
          items: [
            { id: assetId, organisationId: org, projectId, identifier: "FL", name: "Real asset" },
          ],
          nextCursor: null,
        } as never),
  );
  return render(<QuickPredictionDraft organisationId={org} active onSaved={vi.fn()} />);
}
async function associate() {
  fireEvent.change(await screen.findByRole("combobox", { name: "Project" }), {
    target: { value: projectId },
  });
  await screen.findByRole("option", { name: "FL - Real asset" });
  fireEvent.change(screen.getByRole("combobox", { name: "Pipeline asset" }), {
    target: { value: assetId },
  });
}
describe("quick engineering entry", () => {
  it("loads demonstration values only after explicit authorized discovery and user action", async () => {
    const inputs = Object.fromEntries(
      modelInputSpecification.map((field) => [field.name, field.name === "insulation" ? 1 : 2]),
    );
    const sources = Object.fromEntries(
      modelInputSpecification.map((field) => [field.name, "Approved software fixture only"]),
    );
    request.mockImplementation(async (path) =>
      path.endsWith("assessment-demo")
        ? ({ available: true, limitation: "Internal demonstration only", inputs, sources } as never)
        : ({ items: [], nextCursor: null } as never),
    );
    render(<QuickPredictionDraft organisationId={org} active onSaved={vi.fn()} />);
    const load = await screen.findByRole("button", { name: "Load Demonstration Data" });
    expect(screen.getByTestId("model-input-T_inlet")).toHaveValue("");
    fireEvent.click(load);
    expect(screen.getByTestId("model-input-T_inlet")).toHaveValue("2");
    expect(screen.getByText(/entered values match the authorized baseline/)).toBeInTheDocument();
    fireEvent.change(screen.getByTestId("model-input-T_inlet"), { target: { value: "3" } });
    expect(screen.getByText(/modified values remain drafts/)).toBeInTheDocument();
  });
  it("starts all18inputs blank and reviews parsed values without creating records", async () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: "View all inputs" }));
    expect(screen.getAllByTestId(/^model-input-/)).toHaveLength(18);
    for (const field of modelInputSpecification)
      expect(screen.getByTestId(`model-input-${field.name}`)).toHaveValue("");
    fireEvent.change(screen.getByTestId("model-input-T_inlet"), { target: { value: "1e2" } });
    fireEvent.click(screen.getByRole("button", { name: "Review inputs" }));
    expect(screen.getByRole("heading", { name: "Review engineering inputs" })).toBeInTheDocument();
    expect(screen.getByText("100")).toBeInTheDocument();
    expect(screen.getAllByText("Missing")).toHaveLength(17);
    expect(request.mock.calls.every((call) => call[2] !== "POST")).toBe(true);
  });
  it("blocks invalid field types and retains inputs on a failed save", async () => {
    setup();
    await associate();
    fireEvent.change(screen.getByLabelText(/Analysis name/), { target: { value: "Draft" } });
    fireEvent.click(screen.getByRole("button", { name: "View all inputs" }));
    fireEvent.change(screen.getByTestId("model-input-insulation"), { target: { value: "1.5" } });
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Correct the invalid field types");
    expect(request.mock.calls.some((call) => call[2] === "POST")).toBe(false);
    fireEvent.change(screen.getByTestId("model-input-insulation"), { target: { value: "2" } });
    request.mockRejectedValueOnce(new Error("offline"));
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    expect(await screen.findByText(/save could not be confirmed/)).toBeInTheDocument();
    expect(screen.getByTestId("model-input-insulation")).toHaveValue("2");
    expect(screen.getByLabelText(/Analysis name/)).toHaveValue("Draft");
  });
  it("permits an incomplete draft but prevents concurrent duplicate submissions", async () => {
    setup();
    await associate();
    fireEvent.change(screen.getByLabelText(/Analysis name/), { target: { value: "Partial" } });
    let rejectSave: (reason: Error) => void = () => {};
    request.mockImplementationOnce(
      () =>
        new Promise((_resolve, reject) => {
          rejectSave = reject;
        }),
    );
    const save = screen.getByRole("button", { name: "Save draft" });
    fireEvent.click(save);
    fireEvent.click(save);
    await waitFor(() =>
      expect(request.mock.calls.filter((call) => call[2] === "POST")).toHaveLength(1),
    );
    expect(request.mock.calls.find((call) => call[2] === "POST")?.[3]).toEqual({
      name: "Partial",
      description: "",
      modelInputs: {},
      inputSources: {},
    });
    rejectSave(new Error("offline"));
    await screen.findByText(/save could not be confirmed/);
  });
  it("ignores a stale asset response after project selection changes", async () => {
    let resolveAssets: (value: unknown) => void = () => {};
    const second = "00000000-0000-4000-8000-000000000004";
    request.mockImplementation(async (path) =>
      path.includes("/projects?")
        ? ({
            items: [
              { id: projectId, organisationId: org, name: "First" },
              { id: second, organisationId: org, name: "Second" },
            ],
            nextCursor: null,
          } as never)
        : path.includes(second)
          ? ({ items: [], nextCursor: null } as never)
          : ((await new Promise<unknown>((resolve) => {
              resolveAssets = resolve;
            })) as never),
    );
    render(<QuickPredictionDraft organisationId={org} active onSaved={vi.fn()} />);
    await screen.findByRole("option", { name: "First" });
    fireEvent.change(screen.getByRole("combobox", { name: "Project" }), {
      target: { value: projectId },
    });
    fireEvent.change(screen.getByRole("combobox", { name: "Project" }), {
      target: { value: second },
    });
    resolveAssets({
      items: [
        { id: assetId, organisationId: org, projectId, identifier: "OLD", name: "Old asset" },
      ],
      nextCursor: null,
    });
    await waitFor(() =>
      expect(screen.queryByRole("option", { name: "OLD - Old asset" })).not.toBeInTheDocument(),
    );
  });
});
