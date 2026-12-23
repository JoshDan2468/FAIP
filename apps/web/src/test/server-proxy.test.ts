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

  it("removes stale compressed metadata after fetch has decompressed the upstream body", async () => {
    const decoded = JSON.stringify({ status: true });
    const fetchMock = vi.fn(
      async () =>
        new Response(decoded, {
          status: 200,
          headers: {
            "content-type": "application/json",
            "content-encoding": "gzip",
            "content-length": "56",
          },
        }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const response = await proxyApi(
      new Request("https://faip.example.com/api/auth/verify-email-code", {
        method: "POST",
        body: "{}",
      }),
      { API_INTERNAL_URL: "https://faip-api.onrender.com" },
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("content-encoding")).toBeNull();
    expect(response.headers.get("content-length")).toBeNull();
    await expect(response.json()).resolves.toEqual({ status: true });
  });

  it("preserves uncompressed binary responses and their status and end-to-end headers", async () => {
    const bytes = new Uint8Array([0, 1, 2, 255]);
    const fetchMock = vi.fn(
      async () =>
        new Response(bytes, {
          status: 206,
          statusText: "Partial Content",
          headers: {
            "content-type": "application/octet-stream",
            "content-length": String(bytes.length),
            "content-range": "bytes 0-3/12",
            "accept-ranges": "bytes",
          },
        }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const response = await proxyApi(
      new Request("https://faip.example.com/api/v1/download", { headers: { range: "bytes=0-3" } }),
      { API_INTERNAL_URL: "https://faip-api.onrender.com" },
    );

    expect(response.status).toBe(206);
    expect(response.statusText).toBe("Partial Content");
    expect(response.headers.get("content-length")).toBe(String(bytes.length));
    expect(response.headers.get("content-range")).toBe("bytes 0-3/12");
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(bytes);
  });

  it("keeps multiple Set-Cookie values and removes hop-by-hop response headers", async () => {
    const fetchMock = vi.fn(async () => {
      const headers = new Headers({
        connection: "x-upstream-hop, keep-alive",
        "keep-alive": "timeout=5",
        "x-upstream-hop": "discard",
        "content-type": "application/json",
      });
      headers.append("set-cookie", "session=opaque; Path=/; HttpOnly; Secure; SameSite=Lax");
      headers.append("set-cookie", "csrf=opaque; Path=/; Secure; SameSite=Strict");
      return new Response(JSON.stringify({ status: true }), { status: 200, headers });
    });
    vi.stubGlobal("fetch", fetchMock);

    const response = await proxyApi(
      new Request("https://faip.example.com/api/auth/sign-in/email", {
        method: "POST",
        body: "{}",
      }),
      { API_INTERNAL_URL: "https://faip-api.onrender.com" },
    );

    expect(response.headers.get("connection")).toBeNull();
    expect(response.headers.get("keep-alive")).toBeNull();
    expect(response.headers.get("x-upstream-hop")).toBeNull();
    expect(response.headers.getSetCookie()).toEqual([
      "session=opaque; Path=/; HttpOnly; Secure; SameSite=Lax",
      "csrf=opaque; Path=/; Secure; SameSite=Strict",
    ]);
  });

  it.each([
    ["HEAD", 200],
    ["GET", 204],
    ["GET", 304],
    ["GET", 302],
  ] as const)("preserves bodyless %s %i responses", async (method, status) => {
    const fetchMock = vi.fn(
      async () =>
        new Response(
          null,
          status === 302
            ? { status, headers: { location: "https://faip.example.com/login" } }
            : { status },
        ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const response = await proxyApi(
      new Request("https://faip.example.com/api/auth/sign-out", { method }),
      { API_INTERNAL_URL: "https://faip-api.onrender.com" },
    );

    expect(response.status).toBe(status);
    expect(response.body).toBeNull();
    if (status === 302)
      expect(response.headers.get("location")).toBe("https://faip.example.com/login");
  });

  it("strips hop-by-hop request headers and fields nominated by Connection", async () => {
    const fetchMock = vi.fn(async (request: Request) => {
      expect(request.headers.get("connection")).toBeNull();
      expect(request.headers.get("keep-alive")).toBeNull();
      expect(request.headers.get("x-request-hop")).toBeNull();
      return new Response("ok");
    });
    vi.stubGlobal("fetch", fetchMock);

    const response = await proxyApi(
      new Request("https://faip.example.com/api/v1/me", {
        headers: {
          connection: "x-request-hop, keep-alive",
          "keep-alive": "timeout=5",
          "x-request-hop": "discard",
        },
      }),
      { API_INTERNAL_URL: "https://faip-api.onrender.com" },
    );

    expect(response.status).toBe(200);
  });

  it("uses the Node process environment when the hosting adapter provides no env object", async () => {
    const originalOrigin = process.env["API_INTERNAL_URL"];
    process.env["API_INTERNAL_URL"] = "https://faip-api.onrender.com";
    const fetchMock = vi.fn(async (_request: Request) => new Response("ok", { status: 200 }));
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
