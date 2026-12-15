import { afterEach, describe, expect, it, vi } from "vitest";
import { proxyApi } from "../server";

afterEach(() => vi.unstubAllGlobals());

describe("same-origin API edge proxy", () => {
  it("forwards API path, query, method, cookies and body to the fixed HTTPS origin", async () => {
    const fetchMock = vi.fn(async (request: Request) => {
      expect(request.url).toBe("https://faip-api.onrender.com/api/auth/sign-in/email?x=1");
      expect(request.method).toBe("POST");
      expect(request.headers.get("cookie")).toBe("session=opaque");
      expect(request.headers.get("host")).toBeNull();
      expect(await request.text()).toBe("payload");
      return new Response("ok", { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);
    const response = await proxyApi(
      new Request("https://faip.example.com/api/auth/sign-in/email?x=1", {
        method: "POST",
        headers: { cookie: "session=opaque" },
        body: "payload",
      }),
      { API_INTERNAL_URL: "https://faip-api.onrender.com" },
    );
    expect(response.status).toBe(200);
  });

  it("fails closed for missing or unsafe upstream origins", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect((await proxyApi(new Request("https://faip.example.com/api/v1/me"), {})).status).toBe(
      503,
    );
    expect(
      (
        await proxyApi(new Request("https://faip.example.com/api/v1/me"), {
          API_INTERNAL_URL: "http://127.0.0.1:4000",
        })
      ).status,
    ).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
