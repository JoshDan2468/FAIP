import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { EngineeringDraft, EngineeringDraftProvider } from "@/components/app/EngineeringDraft";
import { clearTabDrafts } from "@/lib/session-events";
vi.mock("@tanstack/react-router", () => ({
  useLocation: ({ select }: { select(value: { href: string }): string }) =>
    select({ href: "/app/workspaces/qa/projects?create=true" }),
}));
afterEach(() => {
  cleanup();
  sessionStorage.clear();
});
function Form({ user = "engineer-one" }: { user?: string }) {
  return (
    <EngineeringDraftProvider userId={user}>
      <form>
        <EngineeringDraft kind="project" />
        <label>
          Project
          <input name="name" />
        </label>
        <label>
          Secret
          <input name="password" type="password" />
        </label>
      </form>
    </EngineeringDraftProvider>
  );
}
it("recovers an allowlisted draft after interruption and clears it after save", () => {
  const first = render(<Form />);
  fireEvent.input(screen.getByLabelText("Project"), { target: { value: "Subsea study" } });
  fireEvent.input(screen.getByLabelText("Secret"), { target: { value: "must-not-be-saved" } });
  const record = sessionStorage.getItem(sessionStorage.key(0)!)!;
  expect(record).toContain("Subsea study");
  expect(record).not.toContain("must-not-be-saved");
  first.unmount();
  render(<Form />);
  fireEvent.click(screen.getByRole("button", { name: "Restore draft" }));
  expect(screen.getByLabelText("Project")).toHaveValue("Subsea study");
  fireEvent(screen.getByLabelText("Project").closest("form")!, new Event("faip-draft-saved"));
  expect(sessionStorage.length).toBe(0);
});
it("keeps drafts scoped to the account and removes them on logout", () => {
  const first = render(<Form />);
  fireEvent.input(screen.getByLabelText("Project"), { target: { value: "Private study" } });
  first.unmount();
  render(<Form user="engineer-two" />);
  expect(screen.queryByRole("button", { name: "Restore draft" })).not.toBeInTheDocument();
  clearTabDrafts();
  expect(sessionStorage.length).toBe(0);
});
it("warns when temporary draft recovery cannot be saved", () => {
  const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("Unavailable", "QuotaExceededError");
  });
  try {
    render(<Form />);
    fireEvent.input(screen.getByLabelText("Project"), { target: { value: "A study" } });
    expect(screen.getByRole("status")).toHaveTextContent("Temporary draft recovery is unavailable");
  } finally {
    setItem.mockRestore();
  }
});
it("restores a React-controlled input before reporting success", async () => {
  function ControlledForm() {
    const [value, setValue] = useState("");
    return (
      <EngineeringDraftProvider userId="engineer-one">
        <form>
          <EngineeringDraft kind="project" />
          <label>
            Controlled name
            <input name="name" value={value} onChange={(event) => setValue(event.target.value)} />
          </label>
          <button type="button" onClick={() => setValue((current) => current)}>
            Re-render
          </button>
        </form>
      </EngineeringDraftProvider>
    );
  }
  const key = "faip-draft:engineer-one:project:/app/workspaces/qa/projects?create=true";
  sessionStorage.setItem(
    key,
    JSON.stringify({ expires: Date.now() + 60000, values: { name: "Controlled study" } }),
  );
  render(<ControlledForm />);
  fireEvent.click(screen.getByRole("button", { name: "Restore draft" }));
  expect(await screen.findByText(/Temporary draft restored/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Re-render" }));
  expect(screen.getByLabelText("Controlled name")).toHaveValue("Controlled study");
});
it("does not claim restoration when a draft expires after it is offered", async () => {
  const key = "faip-draft:engineer-one:project:/app/workspaces/qa/projects?create=true";
  sessionStorage.setItem(
    key,
    JSON.stringify({ expires: Date.now() + 60000, values: { name: "Old draft" } }),
  );
  render(<Form />);
  sessionStorage.setItem(
    key,
    JSON.stringify({ expires: Date.now() - 1, values: { name: "Old draft" } }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Restore draft" }));
  expect(await screen.findByText(/temporary draft is no longer available/i)).toBeInTheDocument();
  expect(screen.queryByText(/Temporary draft restored/)).not.toBeInTheDocument();
});
it("does not report success when current values already match", async () => {
  const key = "faip-draft:engineer-one:project:/app/workspaces/qa/projects?create=true";
  sessionStorage.setItem(
    key,
    JSON.stringify({ expires: Date.now() + 60000, values: { name: "" } }),
  );
  render(<Form />);
  fireEvent.click(screen.getByRole("button", { name: "Restore draft" }));
  expect(await screen.findByText(/already match/)).toBeInTheDocument();
  expect(screen.queryByText(/Temporary draft restored/)).not.toBeInTheDocument();
});
