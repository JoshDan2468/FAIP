import { afterEach, describe, expect, it, vi } from "vitest";
import { proxyApi } from "../server";

afterEach(() => vi.unstubAllGlobals());

describe("same-origin API edge proxy", () => {
  it("answers the no-invitation signup check without waking the API", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const response = await proxyApi(
      new Request("https://faip.example.com/api/v1/invitations/pending"),
      {},
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    await expect(response.json()).resolves.toEqual({ pending: false });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("forwards invitation checks when an invitation cookie is present", async () => {
    const fetchMock = vi.fn(async (request: Request) => {
      expect(request.url).toBe("https://faip-api.onrender.com/api/v1/invitations/pending");
      expect(request.headers.get("cookie")).toBe("faip_pending_invite=opaque");
      return Response.json({ pending: false });
    });
    vi.stubGlobal("fetch", fetchMock);

    const response = await proxyApi(
      new Request("https://faip.example.com/api/v1/invitations/pending", {
        headers: { cookie: "faip_pending_invite=opaque" },
      }),
      { API_INTERNAL_URL: "https://faip-api.onrender.com" },
    );

    expect(response.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledOnce();
  });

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

  it("uses the Node process environment when the hosting adapter provides no env object", async () => {
    const originalOrigin = process.env["API_INTERNAL_URL"];
    process.env["API_INTERNAL_URL"] = "https://faip-api.onrender.com";
    const fetchMock = vi.fn(async () => new Response("ok", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    try {
      const response = await proxyApi(new Request("https://faip.example.com/api/v1/health/ready"));
      expect(response.status).toBe(200);
      expect(fetchMock).toHaveBeenCalledOnce();
      expect(fetchMock.mock.calls[0]?.[0]).toBeInstanceOf(Request);
      expect((fetchMock.mock.calls[0]?.[0] as Request).url).toBe(
        "https://faip-api.onrender.com/api/v1/health/ready",
      );
    } finally {
      if (originalOrigin === undefined) delete process.env["API_INTERNAL_URL"];
      else process.env["API_INTERNAL_URL"] = originalOrigin;
    }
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
