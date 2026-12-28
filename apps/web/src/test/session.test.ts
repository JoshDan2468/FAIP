import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  cookie: "",
  setResponseHeader: vi.fn(),
}));

vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => ({ handler: (handler: () => unknown) => handler }),
}));
vi.mock("@tanstack/react-start/server", () => ({
  getRequestHeader: () => mocks.cookie,
  setResponseHeader: mocks.setResponseHeader,
}));

import { getServerSession } from "../lib/session";

afterEach(() => {
  vi.unstubAllGlobals();
  mocks.cookie = "";
});

describe("server session lookup", () => {
  it("does not contact the API when there is no session cookie", async () => {
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);

    await expect(getServerSession()).resolves.toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("renders public routes when the session API is waking or unavailable", async () => {
    const original = process.env["API_INTERNAL_URL"];
    process.env["API_INTERNAL_URL"] = "https://faip-api.example.com";
    mocks.cookie = "__Secure-better-auth.session_token=opaque";
    const fetcher = vi.fn().mockRejectedValue(new Error("upstream timeout"));
    vi.stubGlobal("fetch", fetcher);

    try {
      await expect(getServerSession()).resolves.toBeNull();
      expect(fetcher).toHaveBeenCalledOnce();
    } finally {
      if (original === undefined) delete process.env["API_INTERNAL_URL"];
      else process.env["API_INTERNAL_URL"] = original;
    }
  });
});
