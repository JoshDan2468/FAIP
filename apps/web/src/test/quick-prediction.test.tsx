import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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

beforeAll(() => {
  HTMLElement.prototype.scrollIntoView = vi.fn();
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
  fireEvent.change(screen.getByLabelText("Choose workflow stage"), { target: { value: "5" } });
  const project = screen.getByRole("combobox", { name: "Project" });
  await waitFor(() => expect(project).not.toBeDisabled());
  fireEvent.click(project);
  const projectOption = await screen.findByRole("option", { name: "Real project" });
  fireEvent.click(projectOption);
  const asset = screen.getByRole("combobox", { name: "Pipeline asset" });
  await waitFor(() => expect(asset).not.toBeDisabled());
  fireEvent.click(asset);
  const assetOption = await screen.findByRole("option", { name: "FL · Real asset" });
  fireEvent.click(assetOption);
}
describe("quick engineering entry", () => {
  it("defaults to one guided stage and makes all-input mode explicit", async () => {
    setup();
    expect(screen.getAllByTestId(/^model-input-/)).toHaveLength(5);
    expect(screen.queryByTestId("model-input-D_pipe")).not.toBeInTheDocument();
    expect(screen.queryByText("T_inlet")).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Engineering information for Inlet temperature" }),
    );
    expect(await screen.findByText(/Model key:/)).toBeInTheDocument();
    expect(screen.getByText("T_inlet")).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Engineering information for Inlet temperature" }),
    );

    fireEvent.click(screen.getByRole("button", { name: "View all inputs" }));
    expect(screen.getAllByTestId(/^model-input-/)).toHaveLength(18);
    expect(screen.getByText("All 18 inputs")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "All model inputs" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Guided entry" }));
    expect(screen.getAllByTestId(/^model-input-/)).toHaveLength(5);
  });
  it("edits source notes together while keeping their association with the model fields", async () => {
    setup();
    fireEvent.click(screen.getAllByRole("button", { name: "Source notes" })[0]!);
    const dialog = screen.getByRole("dialog", { name: "Source notes" });
    expect(within(dialog).getAllByLabelText(/^Source note ·/)).toHaveLength(18);
    fireEvent.change(within(dialog).getByLabelText("Source note · Inlet temperature"), {
      target: { value: "Engineering data sheet rev 4" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Done" }));
    fireEvent.click(screen.getByRole("button", { name: "Review & save" }));
    expect(screen.getByText("Source: Engineering data sheet rev 4")).toBeInTheDocument();
  });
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
    fireEvent.click(screen.getByRole("button", { name: "Review & save" }));
    expect(screen.getByRole("heading", { name: "Review engineering inputs" })).toBeInTheDocument();
    expect(screen.getByText("100")).toBeInTheDocument();
    expect(screen.getAllByText("Missing")).toHaveLength(17);
    expect(request.mock.calls.every((call) => call[2] !== "POST")).toBe(true);
  });
  it("blocks invalid field types and retains inputs on a failed save", async () => {
    setup();
    fireEvent.change(screen.getByLabelText(/Analysis name/), { target: { value: "Draft" } });
    fireEvent.click(screen.getByRole("button", { name: "View all inputs" }));
    fireEvent.change(screen.getByTestId("model-input-insulation"), { target: { value: "1.5" } });
    await associate();
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Correct the invalid field types");
    expect(request.mock.calls.some((call) => call[2] === "POST")).toBe(false);
    fireEvent.change(screen.getByLabelText("Choose workflow stage"), { target: { value: "3" } });
    fireEvent.change(await screen.findByTestId("model-input-insulation"), {
      target: { value: "2" },
    });
    fireEvent.change(screen.getByLabelText("Choose workflow stage"), { target: { value: "5" } });
    request.mockRejectedValueOnce(new Error("offline"));
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    expect(await screen.findByText(/save could not be confirmed/)).toBeInTheDocument();
    const insulationSummary = screen
      .getByText(/Insulation code/)
      .closest("div")
      ?.querySelector("dd");
    expect(insulationSummary).toHaveTextContent(/^2/);
    fireEvent.change(screen.getByLabelText("Choose workflow stage"), { target: { value: "0" } });
    expect(screen.getByLabelText(/Analysis name/)).toHaveValue("Draft");
  }, 15000);
  it("permits an incomplete draft but prevents concurrent duplicate submissions", async () => {
    setup();
    fireEvent.change(screen.getByLabelText(/Analysis name/), { target: { value: "Partial" } });
    await associate();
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
    fireEvent.change(screen.getByLabelText("Choose workflow stage"), {
      target: { value: "5" },
    });
    const project = screen.getByRole("combobox", { name: "Project" });
    await waitFor(() => expect(project).not.toBeDisabled());
    fireEvent.click(project);
    const first = await screen.findByRole("option", { name: "First" });
    fireEvent.click(first);
    fireEvent.click(project);
    const secondOption = await screen.findByRole("option", { name: "Second" });
    fireEvent.click(secondOption);
    resolveAssets({
      items: [
        { id: assetId, organisationId: org, projectId, identifier: "OLD", name: "Old asset" },
      ],
      nextCursor: null,
    });
    await waitFor(() =>
      expect(screen.queryByRole("option", { name: "OLD · Old asset" })).not.toBeInTheDocument(),
    );
  });
});
