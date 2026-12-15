import { afterEach, describe, expect, it, vi } from "vitest";
import { preferredWorkspace, rememberWorkspace } from "@/lib/workspace-preference";
afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});
describe("last authorised workspace hint", () => {
  it("resumes only a current membership and scopes hints to each user", () => {
    rememberWorkspace("alice", "company-a");
    rememberWorkspace("bob", "company-b");
    expect(preferredWorkspace("alice", ["company-a", "company-c"])).toBe("company-a");
    expect(preferredWorkspace("bob", ["company-b"])).toBe("company-b");
    expect(preferredWorkspace("charlie", ["company-a"])).toBeNull();
  });
  it("forgets a revoked or forged hint instead of authorising it", () => {
    rememberWorkspace("alice", "revoked");
    expect(preferredWorkspace("alice", ["allowed"])).toBeNull();
    expect(localStorage.getItem("faip:last-workspace:alice")).toBeNull();
  });
  it("falls back to the chooser when storage is unavailable", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(() => rememberWorkspace("alice", "a")).not.toThrow();
    expect(preferredWorkspace("alice", ["a"])).toBeNull();
  });
});
