import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

type WorkerEnv = { API_INTERNAL_URL?: string };

export async function proxyApi(request: Request, env?: WorkerEnv): Promise<Response> {
  // Ordinary signup only needs to know that no invitation is pending. Avoid
  // waking the Render Free API for this read when the browser has no invite
  // cookie; invitation state is still verified by the API whenever a cookie
  // is present and again when the invitation is accepted.
  const incoming = new URL(request.url);
  if (
    request.method === "GET" &&
    incoming.pathname === "/api/v1/invitations/pending" &&
    !/(?:^|;\s*)faip_pending_invite=/.test(request.headers.get("cookie") ?? "")
  ) {
    return Response.json({ pending: false }, { headers: { "cache-control": "no-store" } });
  }

  const origin = env?.API_INTERNAL_URL ?? process.env["API_INTERNAL_URL"];
  if (!origin) return new Response("API service unavailable", { status: 503 });
  let target: URL;
  try {
    target = new URL(origin);
    if (
      target.protocol !== "https:" ||
      target.username ||
      target.password ||
      target.pathname !== "/"
    )
      throw new Error();
  } catch {
    return new Response("API service unavailable", { status: 503 });
  }
  target.pathname = incoming.pathname;
  target.search = incoming.search;
  const headers = new Headers(request.headers);
  headers.delete("host");
  return fetch(
    new Request(target, {
      method: request.method,
      headers,
      body: request.body,
      redirect: "manual",
      ...(request.body ? { duplex: "half" } : {}),
    }),
  );
}

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isH3SwallowedErrorBody(body)) return response;

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function isH3SwallowedErrorBody(body: string): boolean {
  try {
    const payload = JSON.parse(body) as { unhandled?: unknown; message?: unknown };
    return payload.unhandled === true && payload.message === "HTTPError";
  } catch {
    return false;
  }
}

export default {
  async fetch(request: Request, env: WorkerEnv, ctx: unknown) {
    try {
      if (new URL(request.url).pathname.startsWith("/api/")) return await proxyApi(request, env);
      const handler = await getServerEntry();
      const response = await handler.fetch(request, env, ctx);
      return await normalizeCatastrophicSsrResponse(response);
    } catch (error) {
      console.error(error);
      return new Response(renderErrorPage(), {
        status: 500,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }
  },
};
