import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { workspaceRequest } from "@/lib/workspace-client";

afterEach(() => vi.unstubAllGlobals());

describe("workspace request feedback", () => {
  it("hides internal server messages and preserves a useful retry instruction", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          Response.json({ error: { message: "private database detail" } }, { status: 500 }),
        ),
    );
    await expect(workspaceRequest("/test", z.object({}))).rejects.toThrow(
      "The service is temporarily unavailable. Please try again.",
    );
  });
  it("provides a safe scientific-approval explanation without trusting server text", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          Response.json(
            { error: { code: "SCIENTIFIC_APPROVAL_REQUIRED", message: "private detail" } },
            { status: 409 },
          ),
        ),
    );
    await expect(workspaceRequest("/test", z.object({}))).rejects.toThrow(
      "The model version is not scientifically approved for this analysis.",
    );
  });
  it("hides schema validation details for unexpected success responses", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ private: "internal value" })));
    await expect(workspaceRequest("/test", z.object({ id: z.string() }))).rejects.toThrow(
      "The service returned an unexpected response. Please try again.",
    );
  });
  it("keeps network failures distinct", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("private network detail")));
    await expect(workspaceRequest("/test", z.object({}))).rejects.toThrow(
      "Unable to connect. Please try again.",
    );
  });
});
