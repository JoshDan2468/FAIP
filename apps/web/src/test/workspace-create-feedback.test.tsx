import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { WorkspaceCreateForm } from "@/components/app/WorkspaceCreateForm";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
describe("workspace creation feedback", () => {
  it("does not create a second workspace when navigation fails after creation", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(Response.json({ organisationId: "00000000-0000-4000-8000-000000000001" }));
    const onCreated = vi
      .fn()
      .mockRejectedValueOnce(new Error("navigation"))
      .mockResolvedValueOnce(undefined);
    vi.stubGlobal("fetch", fetcher);
    render(<WorkspaceCreateForm kind="personal" onCreated={onCreated} />);
    fireEvent.change(screen.getByLabelText("Workspace name"), {
      target: { value: "My workspace" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create workspace" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Workspace created");
    fireEvent.click(screen.getByRole("button", { name: "Open created workspace" }));
    await waitFor(() => expect(onCreated).toHaveBeenCalledTimes(2));
    expect(fetcher).toHaveBeenCalledOnce();
  });
});
