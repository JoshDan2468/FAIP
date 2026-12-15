import { describe, it, expect, afterEach } from "vitest";
import request from "supertest";
import pino from "pino";
import { Writable } from "node:stream";
import { createApp } from "../app.js";
import { createDatabase } from "../database/client.js";
import { validateServerEnv } from "../config/env.js";
import { listen, shutdown } from "../shared/lifecycle.js";
import type { AuthIntegration } from "../modules/auth/better-auth.js";
import { authenticatedIdentitySchema, healthResponseSchema } from "@faip/contracts";
const env = validateServerEnv({
  NODE_ENV: "test",
  LOG_LEVEL: "silent",
  DATABASE_URL: "postgres://test@127.0.0.1:1/faip_test_deadbeef",
});
const databases: ReturnType<typeof createDatabase>[] = [];
function setup() {
  const database = createDatabase(env.DATABASE_URL);
  databases.push(database);
  return { database, app: createApp({ env, database }) };
}
afterEach(async () => {
  await Promise.all(databases.splice(0).map((db) => db.close()));
});
describe("HTTP foundation", () => {
  it("keeps prediction routes absent from the public Node API", async () => {
    const { app } = setup();
    for (const path of ["/predict", "/api/v1/predict", "/api/v1/inference/predict"]) {
      await request(app).get(path).expect(404);
      await request(app).post(path).set("Origin", env.FRONTEND_ORIGIN).send({}).expect(404);
    }
  });
  it("creates an app without listening and exposes validated liveness", async () => {
    const res = await request(setup().app).get("/api/v1/health").expect(200);
    expect(healthResponseSchema.parse(res.body).database).toBe("not_checked");
    expect(res.headers["x-request-id"]).toMatch(/^[a-f0-9-]{36}$/);
    expect(res.headers["x-powered-by"]).toBeUndefined();
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["cache-control"]).toBe("private, no-store");
  });
  it("reports DB unavailability honestly", async () => {
    const res = await request(setup().app).get("/api/v1/health/ready").expect(503);
    expect(res.body.database).toBe("unavailable");
  });
  it("rejects unapproved CORS origin and permits only configured origin", async () => {
    const { app } = setup();
    await request(app).get("/api/v1/health").set("Origin", "https://attacker.example").expect(403);
    const res = await request(app)
      .get("/api/v1/health")
      .set("Origin", env.FRONTEND_ORIGIN)
      .expect(200);
    expect(res.headers["access-control-allow-origin"]).toBe(env.FRONTEND_ORIGIN);
  });
  it("redirects compact email links to Better Auth without accepting another callback", async () => {
    const database = createDatabase(env.DATABASE_URL);
    databases.push(database);
    const authEnv = validateServerEnv({
      NODE_ENV: "test",
      LOG_LEVEL: "silent",
      DATABASE_URL: env.DATABASE_URL,
      AUTH_BASE_URL: "https://faip.test",
      FRONTEND_ORIGIN: "https://faip.test",
    });
    const app = createApp({ env: authEnv, database, authIntegration: {} as AuthIntegration });
    const token = `${"a".repeat(32)}.${"b".repeat(32)}.${"c".repeat(32)}`;
    const response = await request(app).get(`/api/v?t=${token}&callbackURL=https://evil.test`).expect(302);
    const destination = new URL(response.headers.location);
    expect(destination.origin).toBe(authEnv.AUTH_BASE_URL);
    expect(destination.pathname).toBe("/api/auth/verify-email");
    expect(destination.searchParams.get("token")).toBe(token);
    expect(destination.searchParams.get("callbackURL")).toBe("https://faip.test/verify-email");
    expect(response.headers["referrer-policy"]).toBe("no-referrer");
    await request(app).get("/api/v?t=not-a-signed-token").expect(400);
    await request(app).get("/api/v?t=a.b.c&t=d.e.f").expect(400);
  });
  it("rejects forged identity headers and localStorage-like cookies", async () => {
    for (const path of [
      "/api/v1/me",
      "/api/v1/me/memberships",
      "/api/v1/organisations/00000000-0000-4000-8000-000000000001",
    ]) {
      await request(setup().app)
        .get(path)
        .set("x-user-id", "fake")
        .set("Cookie", "faip.mock.session=demo")
        .expect(401);
    }
  });
  it("sanitizes 404, parser and oversized body errors", async () => {
    const { app } = setup();
    const res = await request(app).get("/missing?token=secret").expect(404);
    expect(res.body.error.requestId).toBe(res.headers["x-request-id"]);
    await request(app)
      .post("/missing")
      .set("Content-Type", "application/json")
      .send('{"secret":')
      .expect(400);
    await request(app)
      .post("/missing")
      .send({ secret: "x".repeat(40000) })
      .expect(413);
  });
  it("does not log URL queries, headers, bodies or unexpected exception text", async () => {
    const { database } = setup();
    let output = "";
    const logger = pino(
      new Writable({
        write(chunk, _encoding, done) {
          output += chunk.toString();
          done();
        },
      }),
    );
    const app = createApp({
      env,
      database,
      logger,
      authentication: {
        async resolveIdentity() {
          throw new Error("sensitive-credential");
        },
      },
    });
    const res = await request(app)
      .get("/api/v1/me?token=query-secret")
      .set("Authorization", "Bearer header-secret")
      .expect(500);
    expect(res.body.error.code).toBe("INTERNAL_ERROR");
    expect(output).not.toMatch(/query-secret|header-secret|sensitive-credential/);
    expect(output).toContain(res.headers["x-request-id"]);
  });
  it("expires provider sessions before database access", async () => {
    const { database } = setup();
    const app = createApp({
      env,
      database,
      authentication: {
        async resolveIdentity() {
          return authenticatedIdentitySchema.parse({
            userId: "00000000-0000-4000-8000-000000000001",
            sessionId: "test-only",
            expiresAt: "2000-01-01T00:00:00.000Z",
          });
        },
      },
    });
    await request(app).get("/api/v1/me").expect(401);
  });
  it("starts a real listener and closes HTTP before database resources", async () => {
    const { app } = setup();
    const server = await listen(app, 0, "127.0.0.1");
    const address = server.address();
    expect(address && typeof address !== "string").toBe(true);
    if (!address || typeof address === "string") throw new Error("No listener");
    const response = await fetch(`http://127.0.0.1:${address.port}/api/v1/health`);
    expect(response.status).toBe(200);
    let closed = false;
    await shutdown(server, async () => {
      expect(server.listening).toBe(false);
      closed = true;
    });
    expect(closed).toBe(true);
  });
});
