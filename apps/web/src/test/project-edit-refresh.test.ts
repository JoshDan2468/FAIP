import { describe, expect, it, vi } from "vitest";
import { refreshAfterProjectEdit } from "@/lib/project-edit-refresh";

describe("project edit route refresh", () => {
  it("reports a failed follow-up refresh without rejecting the completed edit", async () => {
    const invalidate = vi.fn().mockRejectedValue(new Error("loader unavailable"));
    const warn = vi.fn();

    await refreshAfterProjectEdit(invalidate, warn);

    expect(invalidate).toHaveBeenCalledOnce();
    expect(warn).toHaveBeenCalledOnce();
  });

  it("does not report a refresh warning when route invalidation succeeds", async () => {
    const invalidate = vi.fn().mockResolvedValue(undefined);
    const warn = vi.fn();

    await refreshAfterProjectEdit(invalidate, warn);

    expect(invalidate).toHaveBeenCalledOnce();
    expect(warn).not.toHaveBeenCalled();
  });
});
