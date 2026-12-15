import { describe, expect, it, vi } from "vitest";

const notifications = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  warning: vi.fn(),
  info: vi.fn(),
  loading: vi.fn(),
  dismiss: vi.fn(),
}));
vi.mock("sonner", () => ({ toast: notifications }));

import { feedback } from "@/lib/feedback";

describe("feedback", () => {
  it("uses the stable operation key for updating repeated notifications", () => {
    feedback.loading("save-project", "Saving project…");
    feedback.success("save-project", "Project saved.");
    expect(notifications.loading).toHaveBeenCalledWith("Saving project…", { id: "save-project" });
    expect(notifications.success).toHaveBeenCalledWith("Project saved.", { id: "save-project" });
  });
});
