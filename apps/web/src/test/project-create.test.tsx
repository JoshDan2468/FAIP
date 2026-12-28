import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useProjectCreate } from "@/components/app/ProjectCreateContext";
import { ProjectCreateProvider } from "@/components/app/ProjectCreateProvider";

const mocks = vi.hoisted(() => ({
  request: vi.fn(),
  invalidate: vi.fn(),
  success: vi.fn(),
  warning: vi.fn(),
}));

vi.mock("@tanstack/react-router", () => ({
  useRouter: () => ({ invalidate: mocks.invalidate }),
  useLocation: (options: { select?: (state: { href: string }) => unknown } = {}) =>
    options.select
      ? options.select({ href: "/app/workspaces/test" })
      : { href: "/app/workspaces/test" },
}));

vi.mock("@/lib/workspace-client", () => ({ workspaceRequest: mocks.request }));
vi.mock("@/lib/feedback", () => ({
  feedback: { success: mocks.success, warning: mocks.warning },
}));

function OpenProjectButton() {
  const { openProjectCreate } = useProjectCreate();
  return (
    <button onClick={(event) => openProjectCreate(event.currentTarget)}>Create project</button>
  );
}

function renderCreateDialog() {
  return render(
    <ProjectCreateProvider organisationId="00000000-0000-4000-8000-000000000001">
      <OpenProjectButton />
    </ProjectCreateProvider>,
  );
}

async function openDialog() {
  fireEvent.click(screen.getByRole("button", { name: "Create project" }));
  return screen.findByRole("dialog", { name: "Create project" });
}

beforeEach(() => {
  mocks.request.mockReset();
  mocks.invalidate.mockReset().mockResolvedValue(undefined);
  mocks.success.mockReset();
  mocks.warning.mockReset();
});

afterEach(cleanup);

describe("shared project creation dialog", () => {
  it("opens and cancels without sending a create request", async () => {
    renderCreateDialog();
    const dialog = await openDialog();
    expect(within(dialog).getByLabelText("Project name")).toBeRequired();
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(mocks.request).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Create project" })).toHaveFocus();
  });

  it("keeps entered fields and modal open after server failure", async () => {
    mocks.request.mockRejectedValueOnce(new Error("The service is temporarily unavailable."));
    renderCreateDialog();
    const dialog = await openDialog();
    const name = within(dialog).getByLabelText("Project name");
    fireEvent.change(name, { target: { value: "North export system" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Create project" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("temporarily unavailable");
    expect(within(dialog).getByLabelText("Project name")).toHaveValue("North export system");
    expect(screen.getByRole("dialog", { name: "Create project" })).toBeInTheDocument();
  });

  it("saves once, reports success, refreshes route data and closes", async () => {
    let finishRequest: (() => void) | undefined;
    mocks.request.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishRequest = () => resolve({ id: "project-1", version: 1 });
        }),
    );
    renderCreateDialog();
    const dialog = await openDialog();
    fireEvent.change(within(dialog).getByLabelText("Project name"), {
      target: { value: "North export system" },
    });
    const submit = within(dialog).getByRole("button", { name: "Create project" });
    fireEvent.click(submit);
    fireEvent.click(submit);
    expect(mocks.request).toHaveBeenCalledTimes(1);
    expect(submit).toBeDisabled();
    finishRequest?.();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(mocks.success).toHaveBeenCalledWith("project-create", "Project created as revision 1.");
    expect(mocks.invalidate).toHaveBeenCalledOnce();
  });
});
