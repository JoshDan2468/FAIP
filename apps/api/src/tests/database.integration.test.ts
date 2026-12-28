import { beforeAll, afterAll, beforeEach, describe, it, expect } from "vitest";
import EmbeddedPostgres from "embedded-postgres";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer } from "node:net";
import { spawn } from "node:child_process";
import pg from "pg";
import request from "supertest";
import { createDatabase, checkDatabase, type Database } from "../database/client.js";
import { migrateLocalDatabase } from "../database/migrate.js";
import { withIdentity, withOrganisation } from "../database/context.js";
import { organisations, memberships } from "../database/schema.js";
import { createApp } from "../app.js";
import { validateServerEnv } from "../config/env.js";
import { modelInputSpecification, type AuthenticatedIdentity } from "@faip/contracts";
import { createAuthentication } from "../modules/auth/better-auth.js";
import { createLogger } from "../shared/logger.js";
import { checkIdentityDatabase } from "../database/identity-health.js";
import { createOTP } from "@better-auth/utils/otp";
import { sql } from "drizzle-orm";
import { base32 } from "@better-auth/utils/base32";
import type { AuthMail } from "../integrations/mail.js";
import type { InferenceClient } from "../integrations/inference.js";
import { InferenceError } from "../integrations/inference.js";
import {
  checkAssessmentWorkerDatabase,
  createAssessmentExecutionEngine,
} from "../modules/assessments/execution.js";
import { subscriptionService } from "../modules/subscriptions/service.js";
import { createRestrictedAssessmentDemo } from "../modules/assessments/restricted-demo.js";
import { installRestrictedAssessmentDemo } from "./install-restricted-demo.js";
import { MODEL_DEMO_BASELINE, MODEL_DEMO_MODEL_VERSION } from "../modules/admin/model-demo.js";
import type { InferenceResponse } from "@faip/contracts";
import {
  runSandboxCycle,
  reconcileSandbox,
  checkPaymentsDatabase,
} from "../modules/subscriptions/sandbox.js";
import type {
  BillingAdapter,
  VerifiedPayment,
  VerifiedAgreement,
  BillingCommand,
} from "../modules/subscriptions/provider.js";

const registrationFields = {
  discipline: "Flow assurance",
  jobTitle: "Pipeline engineer",
  companyName: "FAIP Engineering",
  onboardingKind: "individual",
  projectName: "Initial pipeline study",
};

let cluster: EmbeddedPostgres;
let directory: string;
let owner: pg.Client;
let runtime: Database;
let ownerUrl: string;
let runtimeUrl: string;
let identityDatabase: Database;
let identityUrl: string;
let workerDatabase: Database;
let workerUrl: string;
let userA: string, userB: string, suspendedUser: string, unverifiedUser: string;
let orgA: string, orgB: string, orgC: string;
const identity = (userId: string): AuthenticatedIdentity => ({
  userId,
  sessionId: "test-adapter-only",
  expiresAt: new Date(Date.now() + 60000).toISOString(),
});

async function freePort() {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("No port");
  await new Promise<void>((resolve) => server.close(() => resolve()));
  return address.port;
}
async function rejectsCode(query: Promise<unknown>, code: string) {
  await expect(query).rejects.toMatchObject({ code });
}
async function rawContext<T>(
  userId: string,
  orgId: string,
  work: (client: pg.PoolClient) => Promise<T>,
) {
  const client = await runtime.pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(
      "SELECT set_config('app.user_id',$1,true), set_config('app.organisation_id',$2,true)",
      [userId, orgId],
    );
    return await work(client);
  } finally {
    await client.query("ROLLBACK");
    client.release();
  }
}
beforeAll(async () => {
  // New cluster and randomly named DB every run. Never consumes DATABASE_URL.
  directory = await mkdtemp(join(tmpdir(), "faip-pg-"));
  const port = await freePort();
  const password = randomBytes(32).toString("hex");
  cluster = new EmbeddedPostgres({
    databaseDir: join(directory, "cluster"),
    user: "faip_test_owner",
    password,
    port,
    persistent: true,
    authMethod: "scram-sha-256",
    postgresFlags: ["-h", "127.0.0.1"],
    onLog: () => {},
    onError: () => {},
  });
  await cluster.initialise();
  await cluster.start();
  const name = `faip_test_${randomBytes(8).toString("hex")}`;
  await cluster.createDatabase(name);
  ownerUrl = `postgres://faip_test_owner:${password}@127.0.0.1:${port}/${name}`;
  await migrateLocalDatabase(ownerUrl);
  owner = new pg.Client({ connectionString: ownerUrl });
  await owner.connect();
  const runtimePassword = randomBytes(32).toString("hex");
  const command = await owner.query(
    "SELECT format('CREATE ROLE faip_test_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD %L', $1::text) AS statement",
    [runtimePassword],
  );
  await owner.query(command.rows[0].statement);
  await owner.query("GRANT faip_runtime TO faip_test_app");
  const authCommand = await owner.query(
    "SELECT format('CREATE ROLE faip_test_auth LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD %L', $1::text) AS statement",
    [runtimePassword],
  );
  await owner.query(authCommand.rows[0].statement);
  await owner.query("GRANT faip_auth TO faip_test_auth");
  const workerCommand = await owner.query(
    "SELECT format('CREATE ROLE faip_test_assessment_worker LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD %L', $1::text) AS statement",
    [runtimePassword],
  );
  await owner.query(workerCommand.rows[0].statement);
  await owner.query("GRANT faip_assessment_worker TO faip_test_assessment_worker");
  identityUrl = `postgres://faip_test_auth:${runtimePassword}@127.0.0.1:${port}/${name}`;
  identityDatabase = createDatabase(identityUrl, 3);
  runtimeUrl = `postgres://faip_test_app:${runtimePassword}@127.0.0.1:${port}/${name}`;
  runtime = createDatabase(runtimeUrl, 1);
  workerUrl = `postgres://faip_test_assessment_worker:${runtimePassword}@127.0.0.1:${port}/${name}`;
  workerDatabase = createDatabase(workerUrl, 3);
  const users = await owner.query(
    "INSERT INTO users(email, display_name, email_verified_at) VALUES ('a@faip.example','A',now()),('b@faip.example','B',now()),('s@faip.example','Suspended',now()),('u@faip.example','Unverified',NULL) RETURNING id",
  );
  [userA, userB, suspendedUser, unverifiedUser] = users.rows.map((row) => row.id);
  await owner.query("UPDATE users SET status='suspended' WHERE id=$1", [suspendedUser]);
  const orgs = await owner.query(
    "INSERT INTO organisations(name) VALUES ('Tenant A'),('Tenant B'),('Tenant C') RETURNING id",
  );
  [orgA, orgB, orgC] = orgs.rows.map((row) => row.id);
  await owner.query(
    "INSERT INTO organisation_memberships(organisation_id,user_id,role,status,accepted_at) VALUES ($1,$4,'owner','active',now()),($2,$5,'owner','active',now()),($3,$4,'viewer','active',now()),($1,$6,'viewer','active',now()),($1,$7,'viewer','active',now())",
    [orgA, orgB, orgC, userA, userB, suspendedUser, unverifiedUser],
  );
}, 120000);
afterAll(async () => {
  await runtime?.close();
  await workerDatabase?.close();
  await identityDatabase?.close();
  await owner?.end();
  if (cluster) await cluster.stop();
  // Only remove the exact test-created temp directory, after PostgreSQL stops.
  if (directory?.startsWith(join(tmpdir(), "faip-pg-")))
    await rm(directory, { recursive: true, force: true });
}, 30000);

describe("disposable PostgreSQL migration, constraints and isolation", () => {
  it("connects using a non-owner runtime login without bypass privileges", async () => {
    await checkDatabase(runtime);
    const result = await runtime.pool.query(
      "SELECT rolsuper,rolbypassrls,rolcreatedb,rolcreaterole FROM pg_roles WHERE rolname=current_user",
    );
    expect(result.rows[0]).toEqual({
      rolsuper: false,
      rolbypassrls: false,
      rolcreatedb: false,
      rolcreaterole: false,
    });
  });
  it("connects using a restricted assessment worker that cannot read assessment tables directly", async () => {
    await checkAssessmentWorkerDatabase(workerDatabase);
    const result = await workerDatabase.pool.query(`
      SELECT rolsuper,rolbypassrls,rolcreatedb,rolcreaterole,
        has_table_privilege(current_user,'public.engineering_assessments','SELECT') AS can_read
      FROM pg_roles WHERE rolname=current_user`);
    expect(result.rows[0]).toEqual({
      rolsuper: false,
      rolbypassrls: false,
      rolcreatedb: false,
      rolcreaterole: false,
      can_read: false,
    });
  });
  it("reapplies migrations without changing data", async () => {
    await migrateLocalDatabase(ownerUrl);
    const result = await owner.query("SELECT count(*)::int n FROM drizzle.__drizzle_migrations");
    expect(result.rows[0].n).toBe(26);
  });
  it("rejects an owner connection for application readiness", async () => {
    const unsafe = createDatabase(ownerUrl);
    try {
      await expect(checkDatabase(unsafe)).rejects.toThrow();
    } finally {
      await unsafe.close();
    }
  });
  it("generates UUIDs in PostgreSQL and enforces normalized unique email", async () => {
    expect(userA).toMatch(/^[a-f0-9-]{36}$/);
    await rejectsCode(
      owner.query("INSERT INTO users(email,display_name) VALUES ('a@faip.example','Duplicate')"),
      "23505",
    );
    await rejectsCode(
      owner.query(
        "INSERT INTO users(email,display_name) VALUES ('A@faip.example','Not normalized')",
      ),
      "23514",
    );
  });
  it("enforces membership uniqueness, FK and active acceptance", async () => {
    await rejectsCode(
      owner.query("INSERT INTO organisation_memberships(organisation_id,user_id) VALUES($1,$2)", [
        orgA,
        userA,
      ]),
      "23505",
    );
    await rejectsCode(
      owner.query(
        "INSERT INTO organisation_memberships(organisation_id,user_id) VALUES(gen_random_uuid(),$1)",
        [userA],
      ),
      "23503",
    );
    await rejectsCode(
      owner.query(
        "INSERT INTO organisation_memberships(organisation_id,user_id,status) VALUES($1,$2,'active')",
        [orgB, userA],
      ),
      "23514",
    );
  });
  it("separates platform privilege from organisation roles", async () => {
    await rejectsCode(
      owner.query("UPDATE organisation_memberships SET role='platform-admin' WHERE user_id=$1", [
        userA,
      ]),
      "22P02",
    );
  });
  it("requires scoped inviters, digests and one pending invitation per email", async () => {
    const sql =
      "INSERT INTO organisation_invitations(organisation_id,email,invited_by_user_id,token_digest,expires_at) VALUES($1,'invite@faip.example',$2,$3,now()+interval '1 day')";
    await rejectsCode(owner.query(sql, [orgB, userA, "a".repeat(64)]), "23503");
    await rejectsCode(owner.query(sql, [orgA, userA, "plaintext-token"]), "23514");
    await owner.query(sql, [orgA, userA, "a".repeat(64)]);
    await rejectsCode(owner.query(sql, [orgA, userA, "b".repeat(64)]), "23505");
    await owner.query(sql, [orgB, userB, "b".repeat(64)]);
  });
  it("returns no identity, membership or tenant data without context", async () => {
    for (const table of [
      "users",
      "organisations",
      "organisation_memberships",
      "audit_events",
      "engineering_assessments",
    ]) {
      expect((await runtime.pool.query(`SELECT * FROM ${table}`)).rows).toEqual([]);
    }
    await rejectsCode(runtime.pool.query("SELECT * FROM faip_scientific_model_approvals"), "42501");
  });
  it("discovers only own memberships across multiple organisations", async () => {
    const rows = await withIdentity(runtime, identity(userA), (db) =>
      db.select().from(memberships),
    );
    expect(rows).toHaveLength(2);
    expect(rows.every((row) => row.userId === userA)).toBe(true);
  });
  it("limits even an unfiltered organisation query to the admitted tenant", async () => {
    const rows = await withOrganisation(runtime, identity(userA), orgA, (db) =>
      db.select().from(organisations),
    );
    expect(rows.map((row) => row.id)).toEqual([orgA]);
  });
  it("rejects tenant B when user A supplies its ID", async () => {
    await expect(
      withOrganisation(runtime, identity(userA), orgB, async () => true),
    ).rejects.toMatchObject({ status: 404 });
  });
  it("RLS rejects a forged tenant selector even outside application authorization", async () => {
    await rawContext(userA, orgB, async (client) => {
      expect((await client.query("SELECT * FROM organisations")).rows).toEqual([]);
      expect((await client.query("SELECT id FROM organisation_invitations")).rows).toEqual([]);
    });
  });
  it("rejects suspended/unverified accounts and suspended membership", async () => {
    for (const id of [suspendedUser, unverifiedUser])
      await expect(
        withOrganisation(runtime, identity(id), orgA, async () => true),
      ).rejects.toMatchObject({ status: 403 });
    await owner.query(
      "UPDATE organisation_memberships SET status='suspended' WHERE organisation_id=$1 AND user_id=$2",
      [orgC, userA],
    );
    try {
      await expect(
        withOrganisation(runtime, identity(userA), orgC, async () => true),
      ).rejects.toMatchObject({ status: 404 });
      await rawContext(userA, orgC, async (client) =>
        expect((await client.query("SELECT * FROM organisations")).rows).toEqual([]),
      );
    } finally {
      await owner.query(
        "UPDATE organisation_memberships SET status='active' WHERE organisation_id=$1 AND user_id=$2",
        [orgC, userA],
      );
    }
  });
  it("clears identity/tenant after commit and rollback on a reused pool connection", async () => {
    await withOrganisation(runtime, identity(userA), orgA, async () => true);
    expect((await runtime.pool.query("SELECT * FROM organisations")).rows).toEqual([]);
    await expect(
      withOrganisation(runtime, identity(userB), orgB, async () => {
        throw new Error("rollback");
      }),
    ).rejects.toThrow("rollback");
    expect((await runtime.pool.query("SELECT * FROM users")).rows).toEqual([]);
    expect(
      (
        await withOrganisation(runtime, identity(userB), orgB, (db) =>
          db.select().from(organisations),
        )
      )[0]?.id,
    ).toBe(orgB);
  });
  it("runtime cannot mutate identities, memberships, tenant rows or read token digests", async () => {
    expect(
      (await runtime.pool.query("UPDATE organisation_memberships SET role='owner'")).rowCount,
    ).toBe(0);
    await rejectsCode(
      runtime.pool.query("INSERT INTO organisations(name) VALUES('rogue')"),
      "42501",
    );
    await rejectsCode(
      runtime.pool.query("SELECT token_digest FROM organisation_invitations"),
      "42501",
    );
  });
  it("enforces audit tenant/actor checks, safe metadata and append-only access", async () => {
    await rawContext(userA, orgA, async (client) => {
      await client.query(
        "INSERT INTO audit_events(scope,actor_user_id,organisation_id,action,target_type) VALUES('organisation',$1,$2,'tenant.read','organisation')",
        [userA, orgA],
      );
      await client.query("COMMIT");
    });
    await rejectsCode(
      rawContext(userA, orgB, (client) =>
        client.query(
          "INSERT INTO audit_events(scope,actor_user_id,organisation_id,action,target_type) VALUES('organisation',$1,$2,'tenant.read','organisation')",
          [userA, orgB],
        ),
      ),
      "42501",
    );
    await rejectsCode(
      owner.query(
        "INSERT INTO audit_events(scope,action,target_type,metadata) VALUES('platform','system.event','system','{\"password\":\"secret\"}')",
      ),
      "23514",
    );
    await rejectsCode(runtime.pool.query("UPDATE audit_events SET action='tamper.event'"), "42501");
    await rejectsCode(owner.query("DELETE FROM audit_events"), "P0001");
  });
  it("validates authenticated DTOs, paging and tenant access over HTTP", async () => {
    const env = validateServerEnv({
      NODE_ENV: "test",
      DATABASE_URL: runtimeUrl,
      LOG_LEVEL: "silent",
    });
    // Test-only DI adapter, never wired in server.ts or exposed through headers.
    const app = createApp({
      env,
      database: runtime,
      authentication: {
        async resolveIdentity() {
          return identity(userA);
        },
      },
    });
    const me = await request(app).get("/api/v1/me").expect(200);
    expect(me.body).toEqual({
      id: userA,
      email: "a@faip.example",
      displayName: "A",
      status: "active",
      emailVerified: true,
      registration: {
        discipline: "",
        jobTitle: "",
        companyName: "",
        onboardingKind: "individual",
        projectName: "",
        projectId: null,
        required: false,
        profileComplete: false,
      },
    });
    const page = await request(app).get("/api/v1/me/memberships?limit=1").expect(200);
    expect(page.body.items).toHaveLength(1);
    const second = await request(app)
      .get(`/api/v1/me/memberships?limit=1&after=${page.body.nextCursor}`)
      .expect(200);
    expect(second.body.items[0].id).not.toBe(page.body.items[0].id);
    await request(app).get("/api/v1/me/memberships?limit=1000").expect(422);
    await request(app).get(`/api/v1/organisations/${orgA}`).expect(200);
    await request(app).get(`/api/v1/organisations/${orgB}`).expect(404);
    await request(app).get("/api/v1/organisations/not-a-uuid").expect(422);
    await request(app).get("/api/v1/health/ready").expect(200);
  });
  it("starts the compiled server with real runtime connectivity", async () => {
    const port = await freePort();
    const child = spawn(process.execPath, ["dist/server.js"], {
      env: {
        ...process.env,
        NODE_ENV: "test",
        DATABASE_URL: runtimeUrl,
        PORT: String(port),
        HOST: "127.0.0.1",
        LOG_LEVEL: "info",
        AUTH_PROVIDER: "unconfigured",
      },
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    const exited = new Promise<void>((resolve) => child.once("exit", () => resolve()));
    try {
      await new Promise<void>((resolve, reject) => {
        const deadline = setTimeout(
          () => reject(new Error("Compiled server startup timed out")),
          10000,
        );
        child.stdout.on("data", (chunk) => {
          if (chunk.toString().includes("API listening")) {
            clearTimeout(deadline);
            resolve();
          }
        });
        child.once("exit", () => {
          clearTimeout(deadline);
          reject(new Error("Compiled server exited before listening"));
        });
        child.once("error", (error) => {
          clearTimeout(deadline);
          reject(error);
        });
      });
      expect((await fetch(`http://127.0.0.1:${port}/api/v1/health/ready`)).status).toBe(200);
      expect((await fetch(`http://127.0.0.1:${port}/api/v1/me`)).status).toBe(401);
    } finally {
      child.kill();
      await exited;
    }
  }, 15000);
});

describe("Better Auth with restricted PostgreSQL identities", () => {
  const origin = "http://localhost:5173";
  const password = "Safe-test-password-2026!";
  const mails: AuthMail[] = [];
  let failMail = false;
  let app: ReturnType<typeof createApp>;
  let authUserId: string;
  let integration: ReturnType<typeof createAuthentication>;
  let authEnv: ReturnType<typeof validateServerEnv>;
  beforeAll(async () => {
    const env = validateServerEnv({
      NODE_ENV: "test",
      DATABASE_URL: runtimeUrl,
      AUTH_PROVIDER: "better-auth",
      AUTH_DATABASE_URL: identityUrl,
      AUTH_BASE_URL: "http://localhost:4000",
      BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
      FRONTEND_ORIGIN: origin,
      LOG_LEVEL: "silent",
    });
    authEnv = env;
    const authIntegration = (integration = createAuthentication(
      env,
      identityDatabase,
      {
        async send(message) {
          if (failMail) throw new Error("Authentication email delivery unavailable");
          mails.push(message);
        },
      },
      createLogger("silent"),
    ));
    app = createApp({ env, database: runtime, authIntegration });
  });
  beforeEach(async () => {
    failMail = false;
    await owner.query("DELETE FROM auth_rate_limits");
  });
  const post = (path: string, body: Record<string, unknown>) =>
    request(app).post(`/api/auth${path}`).set("Origin", origin).send(body);
  async function verifyLatest(email: string) {
    const mail = mails.filter((m) => m.to === email && m.kind === "verification").at(-1);
    if (!mail) throw new Error("Verification email missing");
    await post("/verify-email-code", { email, code: mail.code }).expect(200);
  }
  async function login(email = "auth@faip.example", pass = password) {
    return post("/sign-in/email", { email, password: pass });
  }
  function cookies(response: { headers: Record<string, unknown> }) {
    const value = response.headers["set-cookie"];
    return (Array.isArray(value) ? value : []).map((v: string) => v.split(";")[0]).join("; ");
  }
  it("uses a non-owner identity role with no tenant access", async () => {
    await checkIdentityDatabase(identityDatabase);
    await expect(identityDatabase.pool.query("SELECT * FROM organisations")).rejects.toMatchObject({
      code: "42501",
    });
    await expect(runtime.pool.query("SELECT * FROM auth_accounts")).rejects.toMatchObject({
      code: "42501",
    });
  });
  it("registers, hashes through Better Auth and requires verification", async () => {
    const signupResult = await post("/sign-up/email", {
      privacyAccepted: true,
      name: "Real Engineer",
      email: "auth@faip.example",
      password,
      persona: "researcher",
      callbackURL: `${origin}/verify-email`,
    });
    if (signupResult.status !== 200)
      throw new Error(
        `Registration failed: ${signupResult.status} ${signupResult.body.code} ${signupResult.body.message}`,
      );
    const result = await owner.query(
      "SELECT id,display_name,email,created_at,email_verified,persona,discipline,job_title,company_name,onboarding_kind,onboarding_project_name,onboarding_required FROM users WHERE email='auth@faip.example'",
    );
    authUserId = result.rows[0].id;
    expect(result.rows[0]).toMatchObject({
      display_name: "Real Engineer",
      email: "auth@faip.example",
      created_at: expect.any(Date),
      email_verified: false,
    });
    expect(result.rows[0].persona).toBe("researcher");
    expect(result.rows[0]).toMatchObject({
      discipline: "",
      job_title: "",
      company_name: "",
      onboarding_kind: "individual",
      onboarding_project_name: "",
      onboarding_required: true,
    });
    const account = await owner.query("SELECT password FROM auth_accounts WHERE user_id=$1", [
      authUserId,
    ]);
    expect(account.rows[0].password).not.toBe(password);
    expect(account.rows[0].password.length).toBeGreaterThan(40);
    await login().then((res) => expect(res.status).toBe(403));
    const initialMail = mails.find((message) => message.to === "auth@faip.example");
    const verified = await post("/verify-email-code", {
      email: "auth@faip.example",
      code: initialMail?.code,
    }).expect(200);
    expect(verified.headers["set-cookie"]).toBeUndefined();
    const credentialAfterVerification = await owner.query(
      "SELECT provider_id, account_id, password FROM auth_accounts WHERE user_id=$1",
      [authUserId],
    );
    expect(credentialAfterVerification.rows).toHaveLength(1);
    expect(credentialAfterVerification.rows[0].provider_id).toBe("credential");
    expect(credentialAfterVerification.rows[0].account_id).toBe(authUserId);
    expect(credentialAfterVerification.rows[0].password === account.rows[0].password).toBe(true);
    const signedIn = await login();
    expect(signedIn.status).toBe(200);
    const sessionCookie = cookies(signedIn);
    expect(sessionCookie.length).toBeGreaterThan(0);
    expect(String(signedIn.headers["set-cookie"]).toLowerCase()).toContain("httponly");
    const sessions = await owner.query(
      "SELECT count(*)::int AS count FROM auth_sessions WHERE user_id=$1 AND expires_at>now()",
      [authUserId],
    );
    expect(sessions.rows[0].count).toBe(1);
    await request(app).get("/api/v1/me").set("Cookie", sessionCookie).expect(200);

    expect(
      (
        await owner.query("SELECT email_verified_at IS NOT NULL verified FROM users WHERE id=$1", [
          authUserId,
        ])
      ).rows[0].verified,
    ).toBe(true);
  });
  it("M01 provisions once across concurrent setup, retries and a lost response without completing enrichment", async () => {
    const email = "m01-personal@faip.example";
    await post("/sign-up/email", {
      name: "M01 Personal",
      email,
      password,
      privacyAccepted: true,
      persona: "individual-engineer",
      onboardingKind: "individual",
    }).expect(200);
    await request(app).post("/api/v1/invitations/setup").set("Origin", origin).send({}).expect(401);
    await login(email).then((response) => expect(response.status).toBe(403));
    await verifyLatest(email);
    const cookie = cookies(await login(email));
    const parallelDatabase = createDatabase(runtimeUrl, 5);
    try {
      const parallelApp = createApp({
        env: authEnv,
        database: parallelDatabase,
        authIntegration: integration,
      });
      const setup = () =>
        request(parallelApp)
          .post("/api/v1/invitations/setup")
          .set("Origin", origin)
          .set("Cookie", cookie)
          .send({})
          .expect(200);
      const responses = await Promise.all(Array.from({ length: 5 }, setup));
      const list = (
        await request(app).get("/api/v1/me/organisations").set("Cookie", cookie).expect(200)
      ).body;
      expect(list.items).toHaveLength(1);
      const id = list.items[0].id;
      expect(list.items[0]).toMatchObject({
        name: "M01 Personal's workspace",
        workspaceKind: "personal",
        role: "owner",
      });
      for (const response of responses)
        expect(response.body.workspaceId === null || response.body.workspaceId === id).toBe(true);
      // Discarded responses and a later retry have no durable side effect beyond the one workspace.
      await setup();
      expect(
        (await request(app).get("/api/v1/me/organisations").set("Cookie", cookie)).body.items,
      ).toHaveLength(1);
      const profile = (
        await request(app).get("/api/v1/me/profile").set("Cookie", cookie).expect(200)
      ).body;
      expect(profile).toMatchObject({
        jobTitle: "",
        discipline: "",
        completedAt: null,
        required: true,
      });
      const me = (await request(app).get("/api/v1/me").set("Cookie", cookie).expect(200)).body;
      expect(me.registration).toMatchObject({ required: false, profileComplete: false });
      await request(app)
        .get(`/api/v1/organisations/${id}/workspace`)
        .set("Cookie", cookie)
        .expect(200);
      const empty = (
        await request(app)
          .get(`/api/v1/organisations/${id}/engineering-summary`)
          .set("Cookie", cookie)
          .expect(200)
      ).body;
      expect(empty.projects.count).toBe(0);
      expect(empty.scenarios.count).toBe(0);
      // Restore an interrupted minimum-setup flag; existing engineering records must not be replaced.
      await owner.query("UPDATE users SET onboarding_required=true WHERE email=$1", [email]);
      await setup();
      expect(
        (await request(app).get("/api/v1/me/organisations").set("Cookie", cookie)).body.items[0].id,
      ).toBe(id);
    } finally {
      await parallelDatabase.close();
    }
  }, 20000);
  it("M01 retains Company intent, creates no personal workspace, and counts empty/populated summaries", async () => {
    for (const kind of ["personal", "company"] as const) {
      const email = `m01-summary-${kind}@faip.example`;
      await post("/sign-up/email", {
        name: `M01 ${kind}`,
        email,
        password,
        privacyAccepted: true,
        persona: kind === "company" ? "organisation" : "individual-engineer",
        onboardingKind: kind === "company" ? "new-company" : "individual",
      }).expect(200);
      await verifyLatest(email);
      const cookie = cookies(await login(email));
      const setup = (
        await request(app)
          .post("/api/v1/invitations/setup")
          .set("Origin", origin)
          .set("Cookie", cookie)
          .send({})
          .expect(200)
      ).body;
      let id = setup.workspaceId;
      if (kind === "company") {
        expect(setup).toMatchObject({ accountType: "company", workspaceId: null });
        expect(
          (await request(app).get("/api/v1/me/organisations").set("Cookie", cookie)).body.items,
        ).toHaveLength(0);
        id = (
          await request(app)
            .post("/api/v1/workspaces")
            .set("Origin", origin)
            .set("Cookie", cookie)
            .send({
              kind: "company",
              name: "M01 Summary Company",
              country: "Nigeria",
              industry: "Engineering",
              organisationSize: "2-10",
            })
            .expect(201)
        ).body.organisationId;
      }
      const getSummary = () =>
        request(app)
          .get(`/api/v1/organisations/${id}/engineering-summary`)
          .set("Cookie", cookie)
          .expect(200);
      expect((await getSummary()).body.scenarios).toEqual({ count: 0, recent: [] });
      const project = (
        await request(app)
          .post(`/api/v1/organisations/${id}/projects`)
          .set("Origin", origin)
          .set("Cookie", cookie)
          .send({
            name: "Preserved M01 project",
            status: "draft",
            description: "Synthetic regression record",
          })
          .expect(201)
      ).body;
      const asset = (
        await request(app)
          .post(`/api/v1/organisations/${id}/assets`)
          .set("Origin", origin)
          .set("Cookie", cookie)
          .send({
            projectId: project.id,
            identifier: "M01-01",
            name: "M01 asset",
            description: "",
            assetType: "flowline",
            status: "draft",
            material: "steel",
            insulation: "",
            specifications: {
              lengthM: 1000,
              outerDiameterMm: 300,
              wallThicknessMm: 20,
              designPressureBarg: 100,
              designTemperatureC: 80,
              waterDepthM: 1000,
            },
          })
          .expect(201)
      ).body;
      for (const inputs of [{}, { T_inlet: 20, P_inlet: 30, insulation: 1 }]) {
        await request(app)
          .post(`/api/v1/organisations/${id}/assets/${asset.id}/scenarios`)
          .set("Origin", origin)
          .set("Cookie", cookie)
          .send({
            name: `M01 draft ${Object.keys(inputs).length}`,
            description: "Test values only",
            modelInputs: inputs,
            inputSources: {},
          })
          .expect(201);
      }
      const summary = (await getSummary()).body;
      expect(summary.projects.count).toBe(1);
      expect(summary.assets.count).toBe(1);
      expect(summary.scenarios.count).toBe(2);
      expect(
        summary.scenarios.recent
          .map((item: { providedInputCount: number }) => item.providedInputCount)
          .sort(),
      ).toEqual([0, 3]);
      await request(app)
        .post("/api/v1/invitations/setup")
        .set("Origin", origin)
        .set("Cookie", cookie)
        .send({})
        .expect(200);
      expect((await getSummary()).body).toEqual(summary);
      await request(app)
        .get(`/api/v1/organisations/${orgB}/engineering-summary`)
        .set("Cookie", cookie)
        .expect(404);
    }
  }, 20000);
  it("M01 never provisions an unrelated workspace for invitation intent or a sealed pending invitation", async () => {
    for (const intent of ["existing-project", "individual"] as const) {
      const email = `m01-invited-${intent}@faip.example`;
      await post("/sign-up/email", {
        name: "M01 Invitee",
        email,
        password,
        privacyAccepted: true,
        persona: "organisation",
        onboardingKind: intent,
      }).expect(200);
      await verifyLatest(email);
      const cookie = cookies(await login(email));
      const pending = await request(app)
        .post("/api/v1/invitations/pending")
        .set("Origin", origin)
        .send({ organisationId: orgA, token: "x".repeat(43) })
        .expect(200);
      const combined = cookie + "; " + cookies(pending);
      const setup = await request(app)
        .post("/api/v1/invitations/setup")
        .set("Origin", origin)
        .set("Cookie", combined)
        .send({})
        .expect(200);
      expect(setup.body).toMatchObject({ pendingInvitation: true, workspaceId: null });
      expect(
        (await request(app).get("/api/v1/me/organisations").set("Cookie", cookie)).body.items,
      ).toHaveLength(0);
      await request(app)
        .post("/api/v1/invitations/pending/accept")
        .set("Origin", origin)
        .set("Cookie", combined)
        .send({})
        .expect(404);
      expect(
        (await request(app).get("/api/v1/me/organisations").set("Cookie", cookie)).body.items,
      ).toHaveLength(0);
    }
  }, 20000);
  it("reports a duplicate registration without creating a second identity", async () => {
    const duplicate = await post("/sign-up/email", {
      privacyAccepted: true,
      name: "Other",
      email: "auth@faip.example",
      password,
    }).expect(409);
    expect(duplicate.body.error.code).toBe("EMAIL_ALREADY_REGISTERED");
    expect(duplicate.body.token).toBeUndefined();
    expect(
      (await owner.query("SELECT count(*)::int n FROM users WHERE email='auth@faip.example'"))
        .rows[0].n,
    ).toBe(1);
  });
  it("preserves the original account and password across mixed-case duplicate registrations", async () => {
    const email = "duplicate-case@faip.example";
    const details = { privacyAccepted: true, name: "Original Engineer", email, password };
    await post("/sign-up/email", details).expect(200);
    const duplicateUnverified = await post("/sign-up/email", {
      ...details,
      email: "DUPLICATE-CASE@FAIP.EXAMPLE",
      name: "Replacement",
      password: "Different-test-password-2026!",
    }).expect(409);
    expect(duplicateUnverified.body.error.code).toBe("EMAIL_ALREADY_REGISTERED");
    await verifyLatest(email);
    const duplicateVerified = await post("/sign-up/email", {
      ...details,
      email: "Duplicate-Case@Faip.Example",
      name: "Replacement",
      password: "Different-test-password-2026!",
    }).expect(409);
    expect(duplicateVerified.body.error.code).toBe("EMAIL_ALREADY_REGISTERED");
    const users = await owner.query("SELECT display_name FROM users WHERE email=$1", [email]);
    expect(users.rows).toEqual([{ display_name: "Original Engineer" }]);
    expect((await login(email, password)).status).toBe(200);
    expect((await login(email, "Different-test-password-2026!")).status).toBe(401);
  }, 20000);
  it("allows at most one identity for concurrent registrations with the same normalized email", async () => {
    const email = "concurrent-registration@faip.example";
    const details = { privacyAccepted: true, name: "Concurrent Engineer", email, password };
    const responses = await Promise.all([
      post("/sign-up/email", details),
      post("/sign-up/email", { ...details, email: email.toUpperCase() }),
    ]);
    expect(responses.some((response) => response.status === 200)).toBe(true);
    const result = await owner.query("SELECT count(*)::int AS count FROM users WHERE email=$1", [
      email,
    ]);
    expect(result.rows[0].count).toBe(1);
  }, 20000);
  it("enforces resend cooldown, rejects expired codes, and consumes a valid code once", async () => {
    const email = "resend@faip.example";
    await post("/sign-up/email", {
      privacyAccepted: true,
      name: "Resend Engineer",
      email,
      password,
    }).expect(200);
    const initial = mails.at(-1)?.code;
    expect(initial).toMatch(/^\d{6}$/);
    const mailCount = mails.length;
    const cooldown = await post("/send-verification-email", { email }).expect(200);
    const unknown = await post("/send-verification-email", {
      email: "absent-resend@faip.example",
    }).expect(200);
    expect(cooldown.body).toEqual(unknown.body);
    expect(mails).toHaveLength(mailCount);

    await owner.query(
      "UPDATE auth_verifications SET updated_at=now()-interval '11 minutes' WHERE identifier LIKE 'faip-email-code:%'",
    );
    await post("/verify-email-code", { email, code: initial })
      .expect(400)
      .expect(({ body }) => {
        expect(body.error.code).toBe("EMAIL_CODE_EXPIRED");
      });
    await post("/send-verification-email", { email }).expect(200);
    expect(mails).toHaveLength(mailCount + 1);
    const code = mails.at(-1)?.code;
    const wrong = code === "000000" ? "000001" : "000000";
    await post("/verify-email-code", { email, code: wrong }).expect(400);
    const results = await Promise.all([
      post("/verify-email-code", { email, code }),
      post("/verify-email-code", { email, code }),
    ]);
    expect(results.map((result) => result.status).sort()).toEqual([200, 400]);
  }, 20000);
  it("requires valid registration details and limits repeated guesses and sends", async () => {
    const email = "rate-limit@faip.example";
    const details = { name: "Rate Limit Engineer", email, password, privacyAccepted: true };
    await post("/sign-up/email", { ...details, privacyAccepted: false }).expect(400);
    await post("/sign-up/email", { ...details, email: "bad-address" }).expect(400);
    await post("/sign-up/email", { ...details, name: undefined }).expect(400);
    await owner.query("DELETE FROM auth_rate_limits");
    await post("/sign-up/email", details).expect(200);
    const first = mails.at(-1)?.code;
    const wrong = first === "000000" ? "000001" : "000000";
    for (let attempt = 0; attempt < 5; attempt++) {
      await post("/verify-email-code", { email, code: wrong }).expect(400);
    }
    await post("/verify-email-code", { email, code: first })
      .expect(400)
      .expect(({ body }) => {
        expect(body.error.code).toBe("EMAIL_CODE_ATTEMPTS");
      });
    const count = mails.length;
    for (let attempt = 0; attempt < 5; attempt++) {
      await owner.query(
        "UPDATE auth_verifications SET updated_at=now()-interval '61 seconds' WHERE identifier LIKE 'faip-email-code:%'",
      );
      await post("/send-verification-email", { email }).expect(200);
    }
    expect(mails).toHaveLength(count + 4);
    await post("/verify-email-code", { email, code: first }).expect(400);
    await verifyLatest(email);
  }, 20000);
  it("does not promise delivery or reveal an account when SMTP fails", async () => {
    const email = "failed-delivery@faip.example";
    const sentBefore = mails.length;
    failMail = true;
    try {
      const signup = await post("/sign-up/email", {
        privacyAccepted: true,
        name: "Failed Delivery",
        email,
        password,
      }).expect(200);
      expect(signup.body.message).not.toMatch(/has been sent/i);
      const resend = await post("/send-verification-email", { email }).expect(200);
      const unknown = await post("/send-verification-email", {
        email: "unknown-failed@faip.example",
      }).expect(200);
      expect(resend.body).toEqual(unknown.body);
      expect(JSON.stringify({ signup: signup.body, resend: resend.body })).not.toContain(
        "Authentication email delivery unavailable",
      );
      expect(mails).toHaveLength(sentBefore);
      expect(
        (await owner.query("SELECT count(*)::int n FROM users WHERE email=$1", [email])).rows[0].n,
      ).toBe(1);
      expect(
        (await owner.query("SELECT email_verified FROM users WHERE email=$1", [email])).rows[0]
          .email_verified,
      ).toBe(false);
    } finally {
      failMail = false;
    }
    await owner.query(
      "UPDATE auth_verifications SET updated_at=now()-interval '61 seconds' WHERE identifier LIKE 'faip-email-code:%'",
    );
    await post("/send-verification-email", { email }).expect(200);
    expect(mails).toHaveLength(sentBefore + 1);
    await verifyLatest(email);
  }, 20000);
  it("resumes a saved profile draft after logout and rejects incomplete completion", async () => {
    const email = "profile-resume@faip.example";
    await post("/sign-up/email", {
      privacyAccepted: true,
      name: "Resume Engineer",
      email,
      password,
      callbackURL: `${origin}/verify-email`,
    }).expect(200);
    await request(app).get("/api/v1/me/profile").expect(401);
    await verifyLatest(email);
    let profileCookie = cookies(await login(email));
    const initial = (
      await request(app).get("/api/v1/me/profile").set("Cookie", profileCookie).expect(200)
    ).body;
    const draft = (
      await request(app)
        .patch("/api/v1/me/profile")
        .set("Origin", origin)
        .set("Cookie", profileCookie)
        .send({
          fullName: "Resume Engineer",
          jobTitle: "",
          discipline: "",
          country: "Nigeria",
          experienceRange: "",
          intendedUse: "",
          companyName: "",
          professionalMembership: "",
          expectedVersion: initial.version,
        })
        .expect(200)
    ).body;
    expect(draft.required).toBe(true);
    await request(app)
      .post("/api/v1/me/profile/complete")
      .set("Origin", origin)
      .set("Cookie", profileCookie)
      .send({})
      .expect(422);
    await request(app)
      .post("/api/auth/sign-out")
      .set("Origin", origin)
      .set("Cookie", profileCookie)
      .send({})
      .expect(200);
    profileCookie = cookies(await login(email));
    expect(
      (await request(app).get("/api/v1/me/profile").set("Cookie", profileCookie).expect(200)).body,
    ).toMatchObject({ country: "Nigeria", version: draft.version, required: true });
    await request(app)
      .patch("/api/v1/me/profile")
      .set("Origin", origin)
      .set("Cookie", profileCookie)
      .send({
        fullName: "Resume Engineer",
        jobTitle: "Engineer",
        discipline: "Subsea Engineering",
        country: "Nigeria",
        experienceRange: "0-2",
        intendedUse: "engineering",
        companyName: "",
        professionalMembership: "",
        expectedVersion: draft.version,
      })
      .expect(200);
    await request(app)
      .post("/api/v1/me/profile/complete")
      .set("Origin", origin)
      .set("Cookie", profileCookie)
      .send({})
      .expect(200);
  });
  it("saves engineering onboarding only after verified login without granting project access", async () => {
    await post("/sign-up/email", {
      privacyAccepted: true,
      name: "Unscoped Engineer",
      email: "unscoped@faip.example",
      password,
      ...registrationFields,
    }).expect(400);
    await post("/sign-up/email", {
      privacyAccepted: true,
      name: "Unscoped Engineer",
      email: "unscoped@faip.example",
      password,
    }).expect(200);
    await request(app)
      .patch("/api/v1/me/registration")
      .set("Origin", origin)
      .send(registrationFields)
      .expect(401);
    await verifyLatest("unscoped@faip.example");
    const userCookie = cookies(await login("unscoped@faip.example"));
    await request(app)
      .post("/api/v1/workspaces")
      .set("Origin", origin)
      .set("Cookie", userCookie)
      .send({ kind: "personal", name: "Bypass attempt" })
      .expect(403);
    await request(app)
      .post("/api/v1/me/profile/complete")
      .set("Origin", origin)
      .set("Cookie", userCookie)
      .send({})
      .expect(422);
    await request(app)
      .patch("/api/v1/me/registration")
      .set("Origin", origin)
      .set("Cookie", userCookie)
      .send({ ...registrationFields, onboardingKind: "existing-project", projectName: undefined })
      .expect(422);
    await request(app)
      .patch("/api/v1/me/registration")
      .set("Origin", origin)
      .set("Cookie", userCookie)
      .send({
        ...registrationFields,
        onboardingKind: "existing-project",
        projectName: undefined,
        projectId: "not-a-project-id",
      })
      .expect(422);
    await request(app)
      .patch("/api/v1/me/registration")
      .set("Origin", origin)
      .set("Cookie", userCookie)
      .send({
        ...registrationFields,
        onboardingKind: "existing-project",
        projectName: undefined,
        projectId: "00000000-0000-4000-8000-000000000001",
      })
      .expect(409);
    const profile = (
      await request(app).get("/api/v1/me/profile").set("Cookie", userCookie).expect(200)
    ).body;
    expect(profile.required).toBe(true);
    await request(app)
      .patch("/api/v1/me/profile")
      .set("Origin", origin)
      .set("Cookie", userCookie)
      .send({
        fullName: "Unscoped Engineer",
        jobTitle: "Pipeline engineer",
        discipline: "Flow Assurance Engineering",
        country: "Nigeria",
        experienceRange: "not-a-range",
        intendedUse: "engineering",
        companyName: "",
        professionalMembership: "",
        expectedVersion: profile.version,
      })
      .expect(422);
    const draft = await request(app)
      .patch("/api/v1/me/profile")
      .set("Origin", origin)
      .set("Cookie", userCookie)
      .send({
        fullName: "Unscoped Engineer",
        jobTitle: "Pipeline engineer",
        discipline: "Flow Assurance Engineering",
        country: "Nigeria",
        experienceRange: "3-5",
        intendedUse: "engineering",
        companyName: "",
        professionalMembership: "",
        expectedVersion: profile.version,
      })
      .expect(200);
    expect(draft.body.required).toBe(true);
    expect(
      (await request(app).get("/api/v1/me/profile").set("Cookie", userCookie).expect(200)).body,
    ).toMatchObject({ country: "Nigeria", version: draft.body.version, required: true });
    await request(app)
      .patch("/api/v1/me/profile")
      .set("Origin", origin)
      .set("Cookie", userCookie)
      .send({
        fullName: "Unscoped Engineer",
        jobTitle: "Engineer",
        discipline: "Flow Assurance Engineering",
        country: "Nigeria",
        experienceRange: "",
        intendedUse: "engineering",
        companyName: "",
        professionalMembership: "",
        expectedVersion: profile.version,
      })
      .expect(409);
    await request(app)
      .post("/api/v1/me/profile/complete")
      .set("Origin", origin)
      .set("Cookie", userCookie)
      .send({})
      .expect(200);
    await request(app)
      .post("/api/v1/me/profile/complete")
      .set("Origin", origin)
      .set("Cookie", userCookie)
      .send({})
      .expect(200);
    const completed = (
      await request(app).get("/api/v1/me/profile").set("Cookie", userCookie).expect(200)
    ).body;
    await request(app)
      .patch("/api/v1/me/profile")
      .set("Origin", origin)
      .set("Cookie", userCookie)
      .send({
        fullName: "Unscoped Engineer",
        jobTitle: "Senior Pipeline Engineer",
        discipline: "Flow Assurance Engineering",
        country: "Nigeria",
        experienceRange: "6-10",
        intendedUse: "engineering",
        companyName: "Independent",
        professionalMembership: "",
        expectedVersion: completed.version,
      })
      .expect(200);
    expect(
      (await request(app).get("/api/v1/me/profile").set("Cookie", userCookie).expect(200)).body
        .jobTitle,
    ).toBe("Senior Pipeline Engineer");
    const row = await owner.query(
      "SELECT id,onboarding_required,country,intended_use FROM users WHERE email='unscoped@faip.example'",
    );
    expect(row.rows[0]).toMatchObject({
      onboarding_required: false,
      country: "Nigeria",
      intended_use: "engineering",
    });
    expect(
      (
        await owner.query("SELECT count(*)::int n FROM organisation_memberships WHERE user_id=$1", [
          row.rows[0].id,
        ])
      ).rows[0].n,
    ).toBe(0);
    await request(app)
      .patch("/api/v1/me/registration")
      .set("Origin", origin)
      .set("Cookie", userCookie)
      .send(registrationFields)
      .expect(409);
    await request(app)
      .post("/api/auth/sign-out")
      .set("Origin", origin)
      .set("Cookie", userCookie)
      .send({})
      .expect(200);
    const returnedCookie = cookies(await login("unscoped@faip.example"));
    expect(
      (await request(app).get("/api/v1/me/profile").set("Cookie", returnedCookie).expect(200)).body,
    ).toMatchObject({ jobTitle: "Senior Pipeline Engineer", required: false });
  });
  it("logs in, persists a cookie session and denies cross-organisation access", async () => {
    const response = await login();
    expect(response.status).toBe(200);
    const cookie = cookies(response);
    expect(cookie).toBeTruthy();
    expect(String(response.headers["set-cookie"])).toMatch(/HttpOnly/i);
    expect(String(response.headers["set-cookie"])).toMatch(/SameSite=Lax/i);
    const current = await request(app).get("/api/v1/me").set("Cookie", cookie).expect(200);
    expect(current.body.id).toBe(authUserId);
    await request(app).get("/api/v1/me").set("Cookie", cookie).expect(200);
    await request(app).get(`/api/v1/organisations/${orgA}`).set("Cookie", cookie).expect(404);
    await request(app).get("/api/v1/admin/access").set("Cookie", cookie).expect(403);
  });
  it("denies a verified identity with a missing credential without creating a session", async () => {
    const email = "without-credential@faip.example";
    await post("/sign-up/email", {
      privacyAccepted: true,
      name: "Missing Credential",
      email,
      password,
    }).expect(200);
    await verifyLatest(email);
    const user = await owner.query("SELECT id FROM users WHERE email=$1", [email]);
    await owner.query("DELETE FROM auth_accounts WHERE user_id=$1 AND provider_id='credential'", [
      user.rows[0].id,
    ]);
    const denied = await login(email);
    expect(denied.status).toBe(401);
    expect(denied.body.code).toBe("INVALID_EMAIL_OR_PASSWORD");
    expect(denied.headers["set-cookie"]).toBeUndefined();
  });
  it("keeps recovery responses neutral when the mail transport fails", async () => {
    failMail = true;
    try {
      const known = await post("/request-password-reset", {
        email: "auth@faip.example",
        redirectTo: `${origin}/reset-password`,
      }).expect(200);
      const unknown = await post("/request-password-reset", {
        email: "absent-recovery@faip.example",
        redirectTo: `${origin}/reset-password`,
      }).expect(200);
      expect(known.body).toEqual(unknown.body);
    } finally {
      failMail = false;
    }
  });
  it("uses generic credential failures and rejects invalid sessions", async () => {
    const wrong = await login("auth@faip.example", "Incorrect-password-123!");
    const unknown = await login("unknown@faip.example", "Incorrect-password-123!");
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body.code).toBe(unknown.body.code);
    await request(app)
      .get("/api/v1/me")
      .set("Cookie", "better-auth.session_token=forged")
      .expect(401);
  });
  it("logs out and revokes the server session", async () => {
    const response = await login();
    const cookie = cookies(response);
    await post("/sign-out", {}).set("Cookie", cookie).expect(200);
    await request(app).get("/api/v1/me").set("Cookie", cookie).expect(401);
  });
  it("enforces idle and absolute deadlines without extending sessions for reads", async () => {
    const signedIn = await login();
    const cookie = cookies(signedIn);
    const latest = await owner.query(
      "SELECT id FROM auth_sessions WHERE user_id=$1 ORDER BY created_at DESC LIMIT 1",
      [authUserId],
    );
    const id = latest.rows[0].id;
    await owner.query(
      "UPDATE auth_sessions SET updated_at=now()-interval '28 minutes 30 seconds' WHERE id=$1",
      [id],
    );
    const before = (await owner.query("SELECT updated_at FROM auth_sessions WHERE id=$1", [id]))
      .rows[0].updated_at;
    const warning = await request(app).get("/api/v1/me/session").set("Cookie", cookie).expect(200);
    expect(Date.parse(warning.body.expiresAt) - Date.parse(warning.body.serverTime)).toBeLessThan(
      120_000,
    );
    await request(app).get("/api/v1/me").set("Cookie", cookie).expect(200);
    const after = (await owner.query("SELECT updated_at FROM auth_sessions WHERE id=$1", [id]))
      .rows[0].updated_at;
    expect(after.getTime()).toBe(before.getTime());
    const touches = await Promise.all(
      [1, 2].map(() =>
        request(app)
          .post("/api/v1/me/session/activity")
          .set("Origin", origin)
          .set("Cookie", cookie)
          .send({})
          .expect(200),
      ),
    );
    expect(
      touches.every(
        (result) =>
          Date.parse(result.body.expiresAt) - Date.parse(result.body.serverTime) > 29 * 60_000,
      ),
    ).toBe(true);
    const touched = (await owner.query("SELECT updated_at FROM auth_sessions WHERE id=$1", [id]))
      .rows[0].updated_at;
    await request(app)
      .post("/api/v1/me/session/activity")
      .set("Origin", origin)
      .set("Cookie", cookie)
      .send({})
      .expect(200);
    expect(
      (
        await owner.query("SELECT updated_at FROM auth_sessions WHERE id=$1", [id])
      ).rows[0].updated_at.getTime(),
    ).toBe(touched.getTime());
    await owner.query(
      "UPDATE auth_sessions SET updated_at=now()-interval '31 minutes' WHERE id=$1",
      [id],
    );
    await request(app).get("/api/v1/me").set("Cookie", cookie).expect(401);
    await request(app)
      .post("/api/v1/me/session/activity")
      .set("Origin", origin)
      .set("Cookie", cookie)
      .send({})
      .expect(401);
    expect(
      (await owner.query("SELECT count(*)::int n FROM auth_sessions WHERE id=$1", [id])).rows[0].n,
    ).toBe(0);

    const absoluteCookie = cookies(await login());
    await owner.query(
      "UPDATE auth_sessions SET created_at=now()-interval '12 hours 1 minute', updated_at=now(), expires_at=now()+interval '1 day' WHERE user_id=$1",
      [authUserId],
    );
    await request(app).get("/api/v1/me").set("Cookie", absoluteCookie).expect(401);
    await request(app)
      .post("/api/v1/me/session/activity")
      .set("Origin", origin)
      .set("Cookie", absoluteCookie)
      .send({})
      .expect(401);
  });
  it("rejects expired sessions and suspended accounts", async () => {
    const response = await login();
    const cookie = cookies(response);
    await owner.query(
      "UPDATE auth_sessions SET expires_at=now()-interval '1 minute' WHERE user_id=$1",
      [authUserId],
    );
    await request(app).get("/api/v1/me").set("Cookie", cookie).expect(401);
    const fresh = await login();
    await owner.query("UPDATE users SET status='suspended' WHERE id=$1", [authUserId]);
    try {
      await request(app).get("/api/v1/me").set("Cookie", cookies(fresh)).expect(401);
      expect((await login()).status).toBe(401);
    } finally {
      await owner.query("UPDATE users SET status='active' WHERE id=$1", [authUserId]);
    }
  });
  it("protects mutations against missing/untrusted origins and role escalation", async () => {
    await request(app)
      .post("/api/auth/sign-in/email")
      .send({ email: "auth@faip.example", password })
      .expect(403);
    await request(app)
      .post("/api/auth/sign-in/email")
      .set("Origin", "https://attacker.example")
      .send({ email: "auth@faip.example", password })
      .expect(403);
    await post("/sign-up/email", {
      privacyAccepted: true,
      name: "Escalation",
      email: "escalate@faip.example",
      password,
      role: "platform-admin",
    }).expect(400);
    await post("/update-user", { role: "platform-admin" }).expect(404);
    await expect(
      identityDatabase.pool.query(
        "INSERT INTO platform_administrators(user_id,reason_code) VALUES($1,'ESCALATION')",
        [authUserId],
      ),
    ).rejects.toMatchObject({ code: "42501" });
    await expect(
      identityDatabase.pool.query("UPDATE users SET status='active' WHERE id=$1", [suspendedUser]),
    ).rejects.toMatchObject({ code: "42501" });
  });
  it("resets once, revokes sessions and rejects expired reset links", async () => {
    const logged = await login();
    const cookie = cookies(logged);
    await post("/request-password-reset", {
      email: "auth@faip.example",
      redirectTo: `${origin}/reset-password`,
    }).expect(200);
    const mail = mails.filter((m) => m.kind === "reset").at(-1)!;
    const token = new URL(mail.url).pathname.split("/").at(-1)!;
    const nextPassword = "New-safe-test-password-2026!";
    await post("/reset-password", { token, newPassword: nextPassword }).expect(200);
    await post("/reset-password", { token, newPassword: password }).expect(400);
    await request(app).get("/api/v1/me").set("Cookie", cookie).expect(401);
    expect((await login()).status).toBe(401);
    expect((await login("auth@faip.example", nextPassword)).status).toBe(200);
    await post("/request-password-reset", {
      email: "auth@faip.example",
      redirectTo: `${origin}/reset-password`,
    }).expect(200);
    const expired = new URL(mails.filter((m) => m.kind === "reset").at(-1)!.url).pathname
      .split("/")
      .at(-1)!;
    await owner.query("UPDATE auth_verifications SET expires_at=now()-interval '1 minute'");
    await post("/reset-password", { token: expired, newPassword: password }).expect(400);
  }, 20000);
  it("does not enumerate reset requests and enforces durable login limits", async () => {
    const existing = await post("/request-password-reset", { email: "auth@faip.example" }).expect(
      200,
    );
    const unknown = await post("/request-password-reset", { email: "missing@faip.example" }).expect(
      200,
    );
    expect(existing.body).toEqual(unknown.body);
    const statuses = [];
    for (let i = 0; i < 12; i++)
      statuses.push((await login("missing@faip.example", "Bad-test-password-123!")).status);
    expect(statuses).toContain(429);
    expect(
      (await owner.query("SELECT count(*)::int n FROM auth_rate_limits")).rows[0].n,
    ).toBeGreaterThan(0);
  }, 20000);
  it("records sanitized durable authentication events", async () => {
    const rows = await owner.query(
      "SELECT action,metadata FROM audit_events WHERE action LIKE 'auth.%'",
    );
    expect(rows.rows.some((row) => row.action === "auth.registration")).toBe(true);
    expect(JSON.stringify(rows.rows)).not.toContain(password);
    expect(
      rows.rows.every((row) => Object.keys(row.metadata).every((key) => ["outcome"].includes(key))),
    ).toBe(true);
  });
  it("preserves an existing user ID and memberships through verified recovery", async () => {
    await post("/request-password-reset", {
      email: "a@faip.example",
      redirectTo: `${origin}/reset-password`,
    }).expect(200);
    const url = new URL(
      mails.filter((m) => m.to === "a@faip.example" && m.kind === "reset").at(-1)!.url,
    );
    const callback = await request(app)
      .get(url.pathname + url.search)
      .expect(302);
    expect(new URL(callback.headers.location).origin).toBe(origin);
    const token = new URL(callback.headers.location).searchParams.get("token");
    await post("/reset-password", { token, newPassword: password }).expect(200);
    const logged = await login("a@faip.example");
    expect(logged.status).toBe(200);
    const cookie = cookies(logged);
    const current = await request(app).get("/api/v1/me").set("Cookie", cookie).expect(200);
    expect(current.body.id).toBe(userA);
    await request(app).get(`/api/v1/organisations/${orgA}`).set("Cookie", cookie).expect(200);
    await request(app).get(`/api/v1/organisations/${orgB}`).set("Cookie", cookie).expect(404);
    await request(app).get("/api/v1/admin/access").set("Cookie", cookie).expect(403);
  });
  it("requires explicit operator provisioning for platform identity and supports revocation", async () => {
    const logged = await login("a@faip.example");
    const cookie = cookies(logged);
    const child = spawn(
      process.execPath,
      ["--import", "tsx", "src/modules/admin/provision-cli.ts", userA, "INITIAL_SETUP"],
      {
        env: {
          ...process.env,
          NODE_ENV: "test",
          DATABASE_MIGRATION_URL: ownerUrl,
          ALLOW_LOCAL_MIGRATIONS: "true",
        },
        stdio: "ignore",
        windowsHide: true,
      },
    );
    const code = await new Promise<number | null>((resolve, reject) => {
      child.once("exit", resolve);
      child.once("error", reject);
    });
    expect(code).toBe(0);
    const result = await request(app).get("/api/v1/admin/access").set("Cookie", cookie).expect(403);
    expect(result.body.error.code).toBe("MFA_REQUIRED");
    await owner.query("UPDATE platform_administrators SET revoked_at=now() WHERE user_id=$1", [
      userA,
    ]);
    await request(app).get("/api/v1/admin/access").set("Cookie", cookie).expect(403);
  }, 15000);
  it("uses Secure cookies under HTTPS and does not return a token to JavaScript", async () => {
    const env = validateServerEnv({
      NODE_ENV: "test",
      DATABASE_URL: runtimeUrl,
      AUTH_DATABASE_URL: identityUrl,
      AUTH_PROVIDER: "better-auth",
      AUTH_BASE_URL: "https://faip.test",
      FRONTEND_ORIGIN: "https://faip.test",
      BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
      LOG_LEVEL: "silent",
    });
    const integration = createAuthentication(
      env,
      identityDatabase,
      {
        async send(message) {
          mails.push(message);
        },
      },
      createLogger("silent"),
    );
    const secureApp = createApp({ env, database: runtime, authIntegration: integration });
    const result = await request(secureApp)
      .post("/api/auth/sign-in/email")
      .set("Origin", "https://faip.test")
      .send({ email: "a@faip.example", password })
      .expect(200);
    expect(String(result.headers["set-cookie"])).toMatch(/; Secure/i);
    expect(result.body.token).toBeUndefined();
  });
});

describe("organisation onboarding, invitations and RBAC", () => {
  const origin = "http://localhost:5173",
    password = "Safe-test-password-2026!";
  const mail: AuthMail[] = [];
  let app: ReturnType<typeof createApp>,
    integration: ReturnType<typeof createAuthentication>,
    env: ReturnType<typeof validateServerEnv>;
  const cookiesByUser: Record<string, string> = {};
  const ids: Record<string, string> = {};
  function cookie(response: { headers: Record<string, unknown> }) {
    return ((response.headers["set-cookie"] as string[]) ?? [])
      .map((value) => value.split(";")[0])
      .join("; ");
  }
  const post = (path: string, body: Record<string, unknown>, person = "owner") =>
    request(app)
      .post(`/api/v1${path}`)
      .set("Origin", origin)
      .set("Cookie", cookiesByUser[person] ?? "")
      .send(body);
  const get = (path: string, person = "owner") =>
    request(app)
      .get(`/api/v1${path}`)
      .set("Cookie", cookiesByUser[person] ?? "");
  const patch = (path: string, body: Record<string, unknown>, person = "owner") =>
    request(app)
      .patch(`/api/v1${path}`)
      .set("Origin", origin)
      .set("Cookie", cookiesByUser[person] ?? "")
      .send(body);
  const remove = (path: string, person = "owner") =>
    request(app)
      .delete(`/api/v1${path}`)
      .set("Origin", origin)
      .set("Cookie", cookiesByUser[person] ?? "")
      .send({});
  async function create() {
    const response = await post("/organisations", {
      name: "Test workspace",
      industry: "Engineering",
      country: "Nigeria",
      description: "Tenant test",
    }).expect(201);
    return String(response.body.organisationId);
  }
  function tokenFor(email: string) {
    const url = new URL(mail.filter((m) => m.kind === "invitation" && m.to === email).at(-1)!.url);
    expect(url.origin).toBe(origin);
    expect(url.pathname).toBe("/accept-invitation");
    return new URLSearchParams(url.hash.slice(1)).get("token")!;
  }
  async function join(org: string, person: string, role = "engineer") {
    const invite = await post(`/organisations/${org}/invitations`, {
      email: person === "admin" ? "b@faip.example" : `${person}@workspace.example`,
      role,
    }).expect(201);
    const token = tokenFor(person === "admin" ? "b@faip.example" : `${person}@workspace.example`);
    await post("/invitations/accept", { organisationId: org, token }, person).expect(200);
    return invite.body.id as string;
  }
  beforeAll(async () => {
    env = validateServerEnv({
      NODE_ENV: "test",
      DATABASE_URL: runtimeUrl,
      AUTH_DATABASE_URL: identityUrl,
      AUTH_PROVIDER: "better-auth",
      AUTH_BASE_URL: "http://localhost:4000",
      FRONTEND_ORIGIN: origin,
      BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
      LOG_LEVEL: "silent",
    });
    integration = createAuthentication(
      env,
      identityDatabase,
      {
        async send(message) {
          mail.push(message);
        },
      },
      createLogger("silent"),
    );
    app = createApp({
      env,
      database: runtime,
      authIntegration: integration,
      mailer: {
        async send(message) {
          mail.push(message);
        },
      },
    });
    for (const [person, email] of Object.entries({
      owner: "a@faip.example",
      admin: "b@faip.example",
      engineer: "engineer@workspace.example",
      viewer: "viewer@workspace.example",
      outsider: "outsider@workspace.example",
    })) {
      await owner.query("DELETE FROM auth_rate_limits");
      if (person === "owner" || person === "admin") {
        await request(app)
          .post("/api/auth/request-password-reset")
          .set("Origin", origin)
          .send({ email, redirectTo: `${origin}/reset-password` })
          .expect(200);
        const reset = new URL(
          mail.filter((m) => m.kind === "reset" && m.to === email).at(-1)!.url,
        ).pathname
          .split("/")
          .at(-1)!;
        await request(app)
          .post("/api/auth/reset-password")
          .set("Origin", origin)
          .send({ token: reset, newPassword: password })
          .expect(200);
      } else {
        await request(app)
          .post("/api/auth/sign-up/email")
          .set("Origin", origin)
          .send({
            privacyAccepted: true,
            name: person,
            email,
            password,
            callbackURL: `${origin}/verify-email`,
          })
          .expect(200);
        await request(app)
          .post("/api/auth/verify-email-code")
          .set("Origin", origin)
          .send({
            email,
            code: mail.filter((m) => m.kind === "verification" && m.to === email).at(-1)?.code,
          })
          .expect(200);
      }
      const logged = await request(app)
        .post("/api/auth/sign-in/email")
        .set("Origin", origin)
        .send({ email, password })
        .expect(200);
      cookiesByUser[person] = cookie(logged);
      ids[person] = (await owner.query("SELECT id FROM users WHERE email=$1", [email])).rows[0].id;
      if (person !== "owner" && person !== "admin") {
        const profile = (await get("/me/profile", person).expect(200)).body;
        await patch(
          "/me/profile",
          {
            fullName: person,
            jobTitle: "Engineer",
            discipline: "Flow Assurance Engineering",
            country: "Nigeria",
            experienceRange: "",
            intendedUse: "engineering",
            companyName: "",
            professionalMembership: "",
            expectedVersion: profile.version,
          },
          person,
        ).expect(200);
        await post("/me/profile/complete", {}, person).expect(200);
      }
    }
  }, 30000);
  beforeEach(async () => {
    await owner.query("DELETE FROM auth_rate_limits");
  });
  it("creates classified personal and company workspaces without claiming verification", async () => {
    const personal = await post("/workspaces", {
      kind: "personal",
      name: "Solo flow studies",
    }).expect(201);
    const retries = await Promise.all([
      post("/workspaces", { kind: "personal", name: "Solo flow studies" }).expect(201),
      post("/workspaces", { kind: "personal", name: "Solo flow studies" }).expect(201),
    ]);
    expect(retries.map((result) => result.body.organisationId)).toEqual([
      personal.body.organisationId,
      personal.body.organisationId,
    ]);
    const company = await post("/workspaces", {
      kind: "company",
      name: "Atlantic Subsea",
      country: "Nigeria",
      industry: "Subsea engineering",
      organisationSize: "11-50",
      website: "https://atlantic.example",
      registrationNumber: "RC-123",
      emailDomain: "atlantic.example",
    }).expect(201);
    const personalId = personal.body.organisationId as string;
    const companyId = company.body.organisationId as string;
    expect(personalId).not.toBe(companyId);
    expect((await get(`/organisations/${personalId}/workspace`)).body.organisation).toMatchObject({
      workspaceKind: "personal",
      verificationStatus: "not_applicable",
    });
    expect((await get(`/organisations/${companyId}/workspace`)).body.organisation).toMatchObject({
      workspaceKind: "company",
      verificationStatus: "not_requested",
      organisationSize: "11-50",
      emailDomain: "atlantic.example",
    });
    expect((await get(`/organisations/${companyId}/workspace`)).body.membership.role).toBe("owner");
    const companyVersion = (await get(`/organisations/${companyId}/workspace`)).body.organisation
      .version;
    await patch(`/organisations/${companyId}`, {
      name: "Atlantic Subsea",
      industry: "Subsea engineering",
      country: "Nigeria",
      description: "",
      organisationSize: "51-200",
      version: companyVersion,
      verificationStatus: "verified",
    }).expect(422);
    await patch(`/organisations/${companyId}`, {
      name: "Atlantic Subsea",
      industry: "Subsea engineering",
      country: "Nigeria",
      description: "",
      organisationSize: "51-200",
      version: companyVersion,
    }).expect(200);
    expect((await get(`/organisations/${companyId}/workspace`)).body.organisation).toMatchObject({
      organisationSize: "51-200",
      verificationStatus: "not_requested",
    });
    await rawContext(userA, companyId, async (client) => {
      await expect(
        client.query("UPDATE organisations SET verification_status='verified' WHERE id=$1", [
          companyId,
        ]),
      ).rejects.toMatchObject({ code: "42501" });
    });
    await get(`/organisations/${companyId}/workspace`, "engineer").expect(404);
    await post(`/organisations/${personalId}/invitations`, {
      email: "engineer@workspace.example",
      role: "engineer",
    }).expect(403);
    await post("/workspaces", {
      kind: "company",
      name: "Invalid",
      country: "",
      industry: "",
      organisationSize: "11-50",
    }).expect(422);
    await post("/workspaces", {
      kind: "company",
      name: "Invalid",
      country: "Nigeria",
      industry: "Energy",
      organisationSize: "11-50",
      website: "http://insecure.example",
    }).expect(422);
    await remove(`/me/organisations/${companyId}`).expect(409);
    await join(companyId, "engineer");
    await remove(`/me/organisations/${companyId}`, "engineer").expect(204);
    await get(`/organisations/${companyId}/workspace`, "engineer").expect(404);
    expect(
      (
        await owner.query(
          "SELECT action FROM audit_events WHERE organisation_id=$1 AND action='member.left'",
          [companyId],
        )
      ).rowCount,
    ).toBe(1);
  });
  it("preserves an anonymous invitation in a sealed cookie through signup and verified login", async () => {
    const org = await create();
    await post(`/organisations/${org}/projects`, {
      name: "Private baseline",
      description: "",
      status: "draft",
    }).expect(201);
    const invitedEmail = "pending-onboarding@workspace.example";
    await post(`/organisations/${org}/invitations`, { email: invitedEmail, role: "viewer" }).expect(
      201,
    );
    const token = tokenFor(invitedEmail);
    const captured = await request(app)
      .post("/api/v1/invitations/pending")
      .set("Origin", origin)
      .send({ organisationId: org, token })
      .expect(200);
    const pendingCookie = cookie(captured);
    expect(String(captured.headers["set-cookie"])).toMatch(/HttpOnly/);
    expect(
      (
        await request(app)
          .get("/api/v1/invitations/pending")
          .set("Cookie", pendingCookie)
          .expect(200)
      ).body,
    ).toEqual({ pending: true, organisationId: org });
    const middle = Math.floor(pendingCookie.length / 2);
    const tampered =
      pendingCookie.slice(0, middle) +
      (pendingCookie[middle] === "A" ? "B" : "A") +
      pendingCookie.slice(middle + 1);
    expect(
      (await request(app).get("/api/v1/invitations/pending").set("Cookie", tampered).expect(200))
        .body,
    ).toEqual({ pending: false });
    await request(app)
      .post("/api/v1/invitations/pending/accept")
      .set("Origin", origin)
      .set("Cookie", `${cookiesByUser.owner}; ${pendingCookie}`)
      .send({})
      .expect(404);
    await request(app)
      .post("/api/auth/sign-up/email")
      .set("Origin", origin)
      .send({
        privacyAccepted: true,
        name: "Invited Analyst",
        email: invitedEmail,
        password,
        callbackURL: `${origin}/verify-email`,
      })
      .expect(200);
    await request(app)
      .post("/api/auth/verify-email-code")
      .set("Origin", origin)
      .send({
        email: invitedEmail,
        code: mail.filter((m) => m.kind === "verification" && m.to === invitedEmail).at(-1)?.code,
      })
      .expect(200);
    const signedIn = await request(app)
      .post("/api/auth/sign-in/email")
      .set("Origin", origin)
      .send({ email: invitedEmail, password })
      .expect(200);
    const memberCookie = `${cookie(signedIn)}; ${pendingCookie}`;
    await request(app)
      .post("/api/v1/invitations/pending/accept")
      .set("Origin", origin)
      .set("Cookie", memberCookie)
      .send({})
      .expect(200);
    await request(app)
      .get(`/api/v1/organisations/${org}/workspace`)
      .set("Cookie", memberCookie)
      .expect(403);
    const invitedId = (await owner.query("SELECT id FROM users WHERE email=$1", [invitedEmail]))
      .rows[0].id;
    await rawContext(invitedId, org, async (client) => {
      expect(
        (await client.query("SELECT id FROM engineering_projects WHERE organisation_id=$1", [org]))
          .rows,
      ).toEqual([]);
    });
    const profile = (
      await request(app).get("/api/v1/me/profile").set("Cookie", memberCookie).expect(200)
    ).body;
    await request(app)
      .patch("/api/v1/me/profile")
      .set("Origin", origin)
      .set("Cookie", memberCookie)
      .send({
        fullName: "Invited Analyst",
        jobTitle: "Engineer",
        discipline: "Flow Assurance Engineering",
        country: "Nigeria",
        experienceRange: "",
        intendedUse: "engineering",
        companyName: "",
        professionalMembership: "",
        expectedVersion: profile.version,
      })
      .expect(200);
    await request(app)
      .post("/api/v1/me/profile/complete")
      .set("Origin", origin)
      .set("Cookie", memberCookie)
      .send({})
      .expect(200);
    expect(
      (
        await request(app)
          .get(`/api/v1/organisations/${org}/workspace`)
          .set("Cookie", memberCookie)
          .expect(200)
      ).body.membership.role,
    ).toBe("viewer");
  });
  it("requires authenticated sessions and trusted mutation origins", async () => {
    await request(app)
      .post("/api/v1/organisations")
      .set("Origin", origin)
      .send({ name: "No session" })
      .expect(401);
    await request(app)
      .post("/api/v1/organisations")
      .set("Cookie", cookiesByUser.owner)
      .send({ name: "No origin" })
      .expect(403);
    await post("/organisations", { name: "Unsafe", ownerId: ids.outsider }).expect(422);
  });
  it("creates organisation, initial owner and audit atomically without billing", async () => {
    const org = await create();
    const view = await get(`/organisations/${org}/workspace`).expect(200);
    expect(view.body.membership.role).toBe("owner");
    expect(view.body.organisation.industry).toBe("Engineering");
    expect(
      (
        await owner.query(
          "SELECT count(*)::int n FROM organisation_memberships WHERE organisation_id=$1 AND role='owner' AND status='active'",
          [org],
        )
      ).rows[0].n,
    ).toBe(1);
    expect(
      (
        await owner.query(
          "SELECT count(*)::int n FROM audit_events WHERE organisation_id=$1 AND action='organisation.created'",
          [org],
        )
      ).rows[0].n,
    ).toBe(1);
    const invalid = await post("/organisations", { name: "", industry: "Engineering" }).expect(422);
    expect(invalid.body.error.code).toBe("VALIDATION_ERROR");
  });
  it("lists and switches multiple workspaces using server-verified membership", async () => {
    const first = await create(),
      second = await create();
    const list = await get("/me/organisations?limit=100").expect(200);
    expect(list.body.items.map((item: { id: string }) => item.id)).toEqual(
      expect.arrayContaining([first, second]),
    );
    await get(`/organisations/${first}/workspace`).set("X-Organisation-ID", orgB).expect(200);
    await get(`/organisations/${orgB}/workspace`).set("X-Organisation-ID", first).expect(404);
    const page = await get("/me/organisations?limit=1").expect(200);
    expect(page.body.nextCursor).toBeTruthy();
    const next = await get(`/me/organisations?limit=1&after=${page.body.nextCursor}`).expect(200);
    expect(next.body.items[0].id).not.toBe(page.body.items[0].id);
  });
  it("updates permitted profile fields and rejects stale versions", async () => {
    const org = await create();
    await patch(`/organisations/${org}`, {
      name: "Updated",
      industry: "Research",
      country: "UK",
      description: "Profile",
      version: 1,
    }).expect(200);
    await patch(`/organisations/${org}`, { name: "Stale", version: 1 }).expect(409);
    await patch(`/organisations/${org}`, { name: "Unsafe", version: 2, status: "archived" }).expect(
      422,
    );
    expect((await get(`/organisations/${org}/workspace`)).body.organisation.version).toBe(2);
  });
  it("stores invitation digests only and verifies email, tenant and single use", async () => {
    const org = await create();
    const response = await post(`/organisations/${org}/invitations`, {
      email: "b@faip.example",
      role: "engineer",
    }).expect(201);
    const token = tokenFor("b@faip.example");
    expect(JSON.stringify(response.body)).not.toContain(token);
    const stored = (
      await owner.query("SELECT token_digest FROM organisation_invitations WHERE id=$1", [
        response.body.id,
      ])
    ).rows[0].token_digest;
    expect(stored).not.toBe(token);
    expect(stored).toMatch(/^[a-f0-9]{64}$/);
    await post("/invitations/accept", { organisationId: org, token }, "outsider").expect(404);
    await post("/invitations/accept", { organisationId: orgB, token }, "admin").expect(404);
    await post("/invitations/accept", { organisationId: org, token }, "admin").expect(200);
    await post("/invitations/accept", { organisationId: org, token }, "admin").expect(404);
    expect((await get(`/organisations/${org}/workspace`, "admin")).body.membership.role).toBe(
      "engineer",
    );
  });
  it("prevents pending duplicates and rejects expired or cancelled invitations", async () => {
    const org = await create();
    const invitation = await post(`/organisations/${org}/invitations`, {
      email: "b@faip.example",
      role: "viewer",
    }).expect(201);
    const token = tokenFor("b@faip.example");
    await post(`/organisations/${org}/invitations`, {
      email: "B@FAIP.EXAMPLE",
      role: "viewer",
    }).expect(409);
    await remove(`/organisations/${org}/invitations/${invitation.body.id}`).expect(204);
    await post("/invitations/accept", { organisationId: org, token }, "admin").expect(404);
    const expired = await post(`/organisations/${org}/invitations`, {
      email: "b@faip.example",
      role: "viewer",
    }).expect(201);
    const expiredToken = tokenFor("b@faip.example");
    await owner.query(
      "UPDATE organisation_invitations SET created_at=now()-interval '8 days',expires_at=now()-interval '1 day' WHERE id=$1",
      [expired.body.id],
    );
    await post("/invitations/accept", { organisationId: org, token: expiredToken }, "admin").expect(
      404,
    );
    expect(
      (await get(`/organisations/${org}/invitations`)).body.items.find(
        (row: { id: string }) => row.id === expired.body.id,
      ).status,
    ).toBe("expired");
    await post(`/organisations/${org}/invitations`, {
      email: "b@faip.example",
      role: "viewer",
    }).expect(201);
  });
  it("serializes concurrent acceptance and prevents duplicate memberships", async () => {
    const org = await create();
    await post(`/organisations/${org}/invitations`, {
      email: "b@faip.example",
      role: "viewer",
    }).expect(201);
    const token = tokenFor("b@faip.example");
    const responses = await Promise.all([
      post("/invitations/accept", { organisationId: org, token }, "admin"),
      post("/invitations/accept", { organisationId: org, token }, "admin"),
    ]);
    expect(responses.map((result) => result.status).sort()).toEqual([200, 404]);
    expect(
      (
        await owner.query(
          "SELECT count(*)::int n FROM organisation_memberships WHERE organisation_id=$1 AND user_id=$2",
          [org, ids.admin],
        )
      ).rows[0].n,
    ).toBe(1);
    await post(`/organisations/${org}/invitations`, {
      email: "b@faip.example",
      role: "engineer",
    }).expect(409);
  });
  it("enforces the owner/admin/engineer/viewer matrix on server mutations", async () => {
    const org = await create();
    await join(org, "admin", "admin");
    await join(org, "engineer");
    await join(org, "viewer", "viewer");
    const roster = await get(`/organisations/${org}/members`).expect(200);
    const member = (person: string) =>
      roster.body.items.find((row: { userId: string }) => row.userId === ids[person]);
    await patch(
      `/organisations/${org}/members/${member("engineer").id}`,
      { role: "viewer" },
      "admin",
    ).expect(204);
    await patch(
      `/organisations/${org}/members/${member("owner").id}`,
      { role: "engineer" },
      "admin",
    ).expect(403);
    await patch(
      `/organisations/${org}/members/${member("viewer").id}`,
      { role: "admin" },
      "admin",
    ).expect(403);
    await post(
      `/organisations/${org}/invitations`,
      { email: "new@workspace.example", role: "admin" },
      "admin",
    ).expect(403);
    await post(
      `/organisations/${org}/invitations`,
      { email: "new@workspace.example", role: "viewer" },
      "viewer",
    ).expect(403);
    await patch(`/organisations/${org}`, { name: "Forbidden", version: 1 }, "engineer").expect(403);
    await get(`/organisations/${org}/members`, "viewer").expect(200);
    await get(`/organisations/${org}/invitations`, "viewer").expect(403);
  });
  it("prevents last-owner removal and transfers ownership through fresh sessions", async () => {
    const org = await create();
    await join(org, "admin", "engineer");
    const roster = (await get(`/organisations/${org}/members`)).body.items;
    const ownerMember = roster.find((row: { userId: string }) => row.userId === ids.owner),
      target = roster.find((row: { userId: string }) => row.userId === ids.admin);
    await remove(`/organisations/${org}/members/${ownerMember.id}`).expect(409);
    await patch(`/organisations/${org}/members/${ownerMember.id}`, { role: "admin" }).expect(409);
    await post(`/organisations/${org}/ownership`, { membershipId: target.id }).expect(204);
    expect((await get(`/organisations/${org}/workspace`, "admin")).body.membership.role).toBe(
      "owner",
    );
    expect((await get(`/organisations/${org}/workspace`)).body.membership.role).toBe("admin");
  });
  it("protects the last owner during concurrent self-removal", async () => {
    const org = await create();
    await join(org, "admin", "engineer");
    await owner.query(
      "UPDATE organisation_memberships SET role='owner' WHERE organisation_id=$1 AND user_id=$2",
      [org, ids.admin],
    );
    const rows = (await get(`/organisations/${org}/members`)).body.items;
    const a = rows.find((r: { userId: string }) => r.userId === ids.owner),
      b = rows.find((r: { userId: string }) => r.userId === ids.admin);
    const results = await Promise.all([
      remove(`/organisations/${org}/members/${a.id}`),
      remove(`/organisations/${org}/members/${b.id}`, "admin"),
    ]);
    expect(results.filter((result) => result.status === 204)).toHaveLength(1);
    expect(
      (
        await owner.query(
          "SELECT count(*)::int n FROM organisation_memberships WHERE organisation_id=$1 AND role='owner' AND status='active'",
          [org],
        )
      ).rows[0].n,
    ).toBe(1);
  });
  it("does not let platform grants bypass tenant isolation or private function privileges", async () => {
    const org = await create();
    await owner.query(
      "INSERT INTO platform_administrators(user_id,reason_code) VALUES($1,'TEST_GRANT')",
      [ids.outsider],
    );
    await get(`/organisations/${org}/workspace`, "outsider").expect(404);
    await get(`/organisations/${org}/members`, "outsider").expect(404);
    await patch(`/organisations/${org}`, { name: "Bypass", version: 1 }, "outsider").expect(404);
    await expect(runtime.pool.query("SET ROLE faip_org_policy")).rejects.toMatchObject({
      code: "42501",
    });
    await expect(
      identityDatabase.pool.query("SELECT public.faip_create_organisation('Bad','','','')"),
    ).rejects.toMatchObject({ code: "42501" });
    expect(
      (await runtime.pool.query("SELECT * FROM public.faip_my_organisations(100,null)")).rows,
    ).toEqual([]);
  });
  it("removes members, blocks stale access and records sanitized audit actions", async () => {
    const org = await create();
    await join(org, "engineer");
    const member = (await get(`/organisations/${org}/members`)).body.items.find(
      (r: { userId: string }) => r.userId === ids.engineer,
    );
    await remove(`/organisations/${org}/members/${member.id}`).expect(204);
    await get(`/organisations/${org}/workspace`, "engineer").expect(404);
    const rows = (
      await owner.query("SELECT action,metadata FROM audit_events WHERE organisation_id=$1", [org])
    ).rows;
    expect(rows.map((row) => row.action)).toEqual(
      expect.arrayContaining([
        "organisation.created",
        "member.invited",
        "invitation.accepted",
        "member.removed",
      ]),
    );
    expect(JSON.stringify(rows)).not.toContain(tokenFor("engineer@workspace.example"));
  });
  it("rolls a business mutation back if its audit insert fails", async () => {
    const org = await create();
    await owner.query("REVOKE INSERT ON audit_events FROM faip_runtime");
    try {
      await patch(`/organisations/${org}`, { name: "Uncommitted", version: 1 }).expect(403);
    } finally {
      await owner.query("GRANT INSERT ON audit_events TO faip_runtime");
    }
    expect((await get(`/organisations/${org}/workspace`)).body.organisation.name).toBe(
      "Test workspace",
    );
  });
  it("revokes undelivered invitations instead of leaving unusable pending links", async () => {
    const org = await create();
    const failing = createApp({
      env,
      database: runtime,
      authIntegration: integration,
      mailer: {
        async send() {
          throw new Error("Test delivery failure");
        },
      },
    });
    await request(failing)
      .post(`/api/v1/organisations/${org}/invitations`)
      .set("Cookie", cookiesByUser.owner)
      .set("Origin", origin)
      .send({ email: "failure@workspace.example", role: "viewer" })
      .expect(503);
    expect(
      (
        await owner.query(
          "SELECT status FROM organisation_invitations WHERE organisation_id=$1 AND email='failure@workspace.example'",
          [org],
        )
      ).rows[0].status,
    ).toBe("revoked");
  });
});

describe("Phase 6 restricted platform reporting", () => {
  const origin = "http://localhost:5173";
  let app: ReturnType<typeof createApp>;
  let disabledDemoApp: ReturnType<typeof createApp>;
  let integration: ReturnType<typeof createAuthentication>;
  let operatorId: string,
    ordinaryId: string,
    cookie: string,
    preMfaCookie: string,
    ordinaryCookie: string;
  let receivedDemoInput: unknown;
  const mail: AuthMail[] = [];
  const grant = () =>
    owner.query(
      "INSERT INTO platform_administrators(user_id,reason_code) VALUES($1,'TEST_REPORTING') ON CONFLICT(user_id) DO UPDATE SET revoked_at=NULL",
      [operatorId],
    );
  const get = (path: string, session = cookie) =>
    request(app).get(`/api/v1/admin${path}`).set("Cookie", session);
  beforeAll(async () => {
    const env = validateServerEnv({
      NODE_ENV: "test",
      DATABASE_URL: runtimeUrl,
      AUTH_DATABASE_URL: identityUrl,
      AUTH_PROVIDER: "better-auth",
      AUTH_BASE_URL: origin,
      FRONTEND_ORIGIN: origin,
      BETTER_AUTH_SECRET: randomBytes(48).toString("hex"),
      LOG_LEVEL: "silent",
      INFERENCE_DEMO_ENABLED: "true",
      INFERENCE_INTERNAL_URL: "http://127.0.0.1:8001",
      INFERENCE_SERVICE_TOKEN: "integration-only-inference-token-0123456789",
    });
    integration = createAuthentication(
      env,
      identityDatabase,
      {
        async send(value) {
          mail.push(value);
        },
      },
      createLogger("silent"),
    );
    const manifest = JSON.parse(
      readFileSync(
        new URL("../../../../services/inference/model-manifest.json", import.meta.url),
        "utf8",
      ),
    ) as { modelVersion: string };
    const baseline = JSON.parse(
      readFileSync(
        new URL("../../../../services/inference/tests/fixtures/baselines.json", import.meta.url),
        "utf8",
      ),
    ) as { baseline: unknown };
    const inferenceClient = {
      async predict(input: unknown) {
        receivedDemoInput = input;
        return { modelVersion: manifest.modelVersion, prediction: baseline.baseline };
      },
    } as unknown as InferenceClient;
    app = createApp({ env, database: runtime, authIntegration: integration, inferenceClient });
    disabledDemoApp = createApp({
      env: validateServerEnv({
        NODE_ENV: "test",
        DATABASE_URL: runtimeUrl,
        AUTH_DATABASE_URL: identityUrl,
        AUTH_PROVIDER: "better-auth",
        AUTH_BASE_URL: origin,
        FRONTEND_ORIGIN: origin,
        BETTER_AUTH_SECRET: "d".repeat(48),
        LOG_LEVEL: "silent",
        INFERENCE_DEMO_ENABLED: "false",
        INFERENCE_INTERNAL_URL: "http://127.0.0.1:8001",
        INFERENCE_SERVICE_TOKEN: "integration-only-inference-token-0123456789",
      }),
      database: runtime,
      authIntegration: integration,
      inferenceClient,
    });
    for (const email of ["control-operator@faip.example", "control-ordinary@faip.example"]) {
      await request(app)
        .post("/api/auth/sign-up/email")
        .set("Origin", origin)
        .send({
          privacyAccepted: true,
          email,
          name: email.startsWith("control-operator") ? "Control Operator" : "Control Ordinary",
          password: "Reporting-test-password-2026!",
          callbackURL: `${origin}/verify-email`,
        })
        .expect(200);
      await request(app)
        .post("/api/auth/verify-email-code")
        .set("Origin", origin)
        .send({
          email,
          code: mail.filter((m) => m.to === email && m.kind === "verification").at(-1)?.code,
        })
        .expect(200);
      const logged = await request(app)
        .post("/api/auth/sign-in/email")
        .set("Origin", origin)
        .send({ email, password: "Reporting-test-password-2026!" })
        .expect(200);
      const session = ((logged.headers["set-cookie"] as unknown as string[]) ?? [])
        .map((v) => v.split(";")[0])
        .join("; ");
      const id = (await owner.query("SELECT id FROM users WHERE email=$1", [email])).rows[0]
        .id as string;
      if (email.startsWith("control-operator")) {
        operatorId = id;
        cookie = session;
      } else {
        ordinaryId = id;
        ordinaryCookie = session;
      }
    }
    await grant();
    expect((await get("/access").expect(403)).body.error.code).toBe("MFA_REQUIRED");
    preMfaCookie = cookie;
    const enrolled = await request(app)
      .post("/api/auth/two-factor/enable")
      .set("Origin", origin)
      .set("Cookie", cookie)
      .send({ password: "Reporting-test-password-2026!", method: "totp" })
      .expect(200);
    const key = base32.decode(new URL(enrolled.body.totpURI).searchParams.get("secret")!);
    const verified = await request(app)
      .post("/api/auth/two-factor/verify-totp")
      .set("Origin", origin)
      .set("Cookie", cookie)
      .send({ code: await createOTP(key).totp() })
      .expect(200);
    cookie = ((verified.headers["set-cookie"] as unknown as string[]) ?? [])
      .map((v) => v.split(";")[0])
      .join("; ");
    await owner.query(
      "INSERT INTO organisation_memberships(organisation_id,user_id,role,status,accepted_at) VALUES($1,$2,'admin','active',now()) ON CONFLICT(organisation_id,user_id) DO UPDATE SET role='admin',status='active',accepted_at=now()",
      [orgB, ordinaryId],
    );
    await owner.query(
      "INSERT INTO organisations(name,status) VALUES('Control Delta','active'),('Control Archived','archived')",
    );
  }, 20000);
  beforeEach(async () => {
    await grant();
    await owner.query("DELETE FROM auth_rate_limits");
  });
  it("denies unauthenticated, ordinary, organisation admin and revoked grant access on every report", async () => {
    for (const path of [
      "/access",
      "/overview",
      "/users",
      "/organisations",
      "/audit",
      "/health",
      "/subscriptions",
    ]) {
      await get(path, "").expect(401);
      await get(path, ordinaryCookie).expect(403);
    }
    await owner.query("UPDATE platform_administrators SET revoked_at=now() WHERE user_id=$1", [
      operatorId,
    ]);
    await get("/overview").expect(403);
  });
  it("exposes reporting only and refuses all administrative mutation paths without MFA", async () => {
    const subscriptions = await get("/subscriptions?page=1&size=1").expect(200);
    expect(subscriptions.body).toMatchObject({
      page: 1,
      size: 1,
      total: 0,
      items: [],
      totals: { subscriptions: 0, allocatedSeats: 0, availableSeats: 0 },
    });
    await get("/subscriptions?size=51").expect(422);
    const access = await get("/access").expect(200);
    expect(access.body).toEqual({
      platformAdministrator: true,
      capabilities: ["reporting.read", "model.demonstration"],
      mfaImplemented: true,
      mutationsEnabled: false,
    });
    for (const method of ["post", "patch", "delete"] as const) {
      const http = request(app);
      const result = await http[method]("/api/v1/admin/users")
        .set("Cookie", cookie)
        .set("Origin", origin)
        .send({})
        .expect(403);
      expect(result.body.error.code).toBe("ADMIN_MUTATIONS_DISABLED");
    }
  });
  it("runs only the verified baseline with fresh MFA and returns a sanitized actual model projection", async () => {
    const path = "/api/v1/admin/model-operations/demo";
    const call = (session = cookie, target = app) =>
      request(target).post(path).set("Cookie", session).set("Origin", origin).send({});
    await call("").expect(401);
    await call(ordinaryCookie).expect(403);
    // Better Auth revokes the pre-MFA session on TOTP verification, so it cannot
    // be replayed as either an authenticated session or fresh MFA proof.
    await call(preMfaCookie).expect(401);
    const success = await call().expect(200);
    expect(success.headers["cache-control"]).toContain("no-store");
    expect(success.body).toMatchObject({
      demoOnly: true,
      scientificStatus: "unvalidated",
      modelVersion: "legacy-v2.1-6dd24a11d145",
      inputSha256: "3376a07a8c52e570c8e925477609acb8531e8a316e48e8a4283e0a0cb0a60044",
      prediction: {
        classification: 1,
        severity: 0.2049,
        risk_level: "MEDIUM",
        physics: { max_subcooling: 24, hydrate_flag: true },
      },
    });
    expect(success.body.prediction.transient.time).toHaveLength(100);
    expect(success.body.prediction.transient.temperature_profile).toHaveLength(100);
    expect(success.body.prediction.recommendations).toBeUndefined();
    expect(success.body.prediction.operational_status).toBeUndefined();
    expect(receivedDemoInput).toEqual(
      JSON.parse(
        readFileSync(
          new URL("../../../../services/inference/tests/fixtures/input.json", import.meta.url),
          "utf8",
        ),
      ),
    );
    await owner.query(
      "UPDATE auth_mfa_sessions SET verified_at=now()-interval '6 minutes' WHERE user_id=$1",
      [operatorId],
    );
    expect((await call().expect(403)).body.error.code).toBe("MFA_REQUIRED");
    await owner.query("UPDATE auth_mfa_sessions SET verified_at=now() WHERE user_id=$1", [
      operatorId,
    ]);
    const disabledResponse = await call(cookie, disabledDemoApp);
    expect(disabledResponse.body.error.code).toBe("MODEL_DEMO_DISABLED");
    expect(disabledResponse.status).toBe(503);
    expect(
      (await request(disabledDemoApp).get("/api/v1/admin/access").set("Cookie", cookie).expect(200))
        .body.capabilities,
    ).toEqual(["reporting.read"]);
  });
  it("sanitizes private service outages and rejects unrecognized model versions or malformed output", async () => {
    const path = "/api/v1/admin/model-operations/demo";
    const failingApp = createApp({
      env: validateServerEnv({
        NODE_ENV: "test",
        DATABASE_URL: runtimeUrl,
        AUTH_DATABASE_URL: identityUrl,
        AUTH_PROVIDER: "better-auth",
        AUTH_BASE_URL: origin,
        FRONTEND_ORIGIN: origin,
        BETTER_AUTH_SECRET: "f".repeat(48),
        LOG_LEVEL: "silent",
        INFERENCE_DEMO_ENABLED: "true",
        INFERENCE_INTERNAL_URL: "http://127.0.0.1:8001",
        INFERENCE_SERVICE_TOKEN: "integration-only-inference-token-0123456789",
      }),
      database: runtime,
      authIntegration: integration,
      inferenceClient: {
        async predict() {
          throw new InferenceError("UNAVAILABLE");
        },
      } as unknown as InferenceClient,
    });
    const outage = await request(failingApp)
      .post(path)
      .set("Cookie", cookie)
      .set("Origin", origin)
      .send({})
      .expect(503);
    expect(outage.body.error.code).toBe("MODEL_DEMO_UNAVAILABLE");
    expect(JSON.stringify(outage.body)).not.toMatch(/hostname|token|upstream/i);

    const wrongModelApp = createApp({
      env: validateServerEnv({
        NODE_ENV: "test",
        DATABASE_URL: runtimeUrl,
        AUTH_DATABASE_URL: identityUrl,
        AUTH_PROVIDER: "better-auth",
        AUTH_BASE_URL: origin,
        FRONTEND_ORIGIN: origin,
        BETTER_AUTH_SECRET: "g".repeat(48),
        LOG_LEVEL: "silent",
        INFERENCE_DEMO_ENABLED: "true",
        INFERENCE_INTERNAL_URL: "http://127.0.0.1:8001",
        INFERENCE_SERVICE_TOKEN: "integration-only-inference-token-0123456789",
      }),
      database: runtime,
      authIntegration: integration,
      inferenceClient: {
        async predict() {
          return { modelVersion: "legacy-v2.1-ffffffffffff", prediction: {} } as never;
        },
      } as unknown as InferenceClient,
    });
    const invalid = await request(wrongModelApp)
      .post(path)
      .set("Cookie", cookie)
      .set("Origin", origin)
      .send({})
      .expect(502);
    expect(invalid.body.error.code).toBe("MODEL_VERSION_UNEXPECTED");
  });
  it("applies the dedicated three-runs-per-minute operator limit", async () => {
    const path = "/api/v1/admin/model-operations/demo";
    const manifest = JSON.parse(
      readFileSync(
        new URL("../../../../services/inference/model-manifest.json", import.meta.url),
        "utf8",
      ),
    ) as { modelVersion: string };
    const baseline = JSON.parse(
      readFileSync(
        new URL("../../../../services/inference/tests/fixtures/baselines.json", import.meta.url),
        "utf8",
      ),
    ) as { baseline: unknown };
    const rateLimitedApp = createApp({
      env: validateServerEnv({
        NODE_ENV: "test",
        DATABASE_URL: runtimeUrl,
        AUTH_DATABASE_URL: identityUrl,
        AUTH_PROVIDER: "better-auth",
        AUTH_BASE_URL: origin,
        FRONTEND_ORIGIN: origin,
        BETTER_AUTH_SECRET: "h".repeat(48),
        LOG_LEVEL: "silent",
        INFERENCE_DEMO_ENABLED: "true",
        INFERENCE_INTERNAL_URL: "http://127.0.0.1:8001",
        INFERENCE_SERVICE_TOKEN: "integration-only-inference-token-0123456789",
      }),
      database: runtime,
      authIntegration: integration,
      inferenceClient: {
        async predict() {
          return { modelVersion: manifest.modelVersion, prediction: baseline.baseline };
        },
      } as unknown as InferenceClient,
    });
    const call = () =>
      request(rateLimitedApp).post(path).set("Cookie", cookie).set("Origin", origin).send({});
    await call().expect(200);
    await call().expect(200);
    await call().expect(200);
    expect((await call().expect(429)).body.error.code).toBe("MODEL_DEMO_RATE_LIMITED");
  });
  it("denies stale sessions and suspended/unverified operators", async () => {
    await owner.query(
      "UPDATE auth_sessions SET created_at=now()-interval '6 minutes' WHERE user_id=$1",
      [operatorId],
    );
    expect((await get("/overview").expect(403)).body.error.code).toBe("REAUTHENTICATION_REQUIRED");
    await owner.query("UPDATE auth_sessions SET created_at=now() WHERE user_id=$1", [operatorId]);
    await owner.query("UPDATE users SET status='suspended' WHERE id=$1", [operatorId]);
    await get("/users").expect(401);
    await owner.query("UPDATE users SET status='active',email_verified=false WHERE id=$1", [
      operatorId,
    ]);
    await get("/users").expect(401);
    await owner.query("UPDATE users SET email_verified=true WHERE id=$1", [operatorId]);
  });
  it("calculates snapshot aggregates from actual platform records and a defined 720-hour window", async () => {
    const { body } = await get("/overview").expect(200);
    const truth = (
      await owner.query(
        `SELECT (SELECT count(*)::int FROM users) users,(SELECT count(*)::int FROM users WHERE email_verified_at IS NOT NULL) verified,(SELECT count(*)::int FROM organisations) orgs,(SELECT count(*)::int FROM organisations WHERE status='active') active,(SELECT count(*)::int FROM organisation_memberships) memberships,(SELECT count(*)::int FROM organisation_memberships WHERE status='active') active_memberships,(SELECT count(*)::int FROM users WHERE created_at>=$1 AND created_at<=$2) recent`,
        [body.windowStart, body.asOf],
      )
    ).rows[0];
    expect(body).toMatchObject({
      totalUsers: truth.users,
      verifiedUsers: truth.verified,
      totalOrganisations: truth.orgs,
      activeOrganisations: truth.active,
      memberships: truth.memberships,
      activeMemberships: truth.active_memberships,
      newRegistrations: truth.recent,
    });
    expect(Date.parse(body.asOf) - Date.parse(body.windowStart)).toBe(720 * 3600000);
    expect(body.recentActivity.length).toBeLessThanOrEqual(10);
  });
  it("paginates, filters, sorts and redacts the user directory", async () => {
    const first = await get("/users?q=control-&sort=email&direction=asc&size=1").expect(200);
    const second = await get("/users?q=control-&sort=email&direction=asc&size=1&page=2").expect(
      200,
    );
    expect(first.body.total).toBe(2);
    expect(second.body.total).toBe(2);
    expect(first.body.items[0].id).not.toBe(second.body.items[0].id);
    expect(first.body.items[0].email.localeCompare(second.body.items[0].email)).toBeLessThan(0);
    expect(Object.keys(first.body.items[0]).sort()).toEqual(
      ["id", "displayName", "email", "verified", "status", "createdAt", "lastActivityAt"].sort(),
    );
    expect(first.body.items[0].lastActivityAt).toBeNull();
    expect((await get("/users?q=control-&verified=no").expect(200)).body.items).toEqual([]);
    expect((await get("/users?q=not-a-real-account").expect(200)).body.total).toBe(0);
    for (const query of ["size=51", "page=0", "sort=password", "q=x&unknown=1", "status=owner"])
      await get(`/users?${query}`).expect(422);
  });
  it("reports organisations with active membership/owner summaries and filters", async () => {
    const filtered = await get("/organisations?q=Control&status=archived").expect(200);
    expect(filtered.body.items).toHaveLength(1);
    expect(filtered.body.items[0]).toMatchObject({
      name: "Control Archived",
      memberCount: 0,
      ownerCount: 0,
      ownerSummary: null,
    });
    const row = (await get(`/organisations?q=${orgB}`).expect(200)).body.items[0];
    const counts = (
      await owner.query(
        "SELECT count(*) FILTER(WHERE status='active')::int n,count(*) FILTER(WHERE status='active' AND role='owner')::int owners FROM organisation_memberships WHERE organisation_id=$1",
        [orgB],
      )
    ).rows[0];
    expect(row.memberCount).toBe(counts.n);
    expect(row.ownerCount).toBe(counts.owners);
    const page1 = await get("/organisations?q=Control&size=1&sort=name&direction=asc").expect(200);
    const page2 = await get(
      "/organisations?q=Control&size=1&sort=name&direction=asc&page=2",
    ).expect(200);
    expect(page1.body.items[0].id).not.toBe(page2.body.items[0].id);
  });
  it("projects audit fields across authorised scopes with filters and correlation only", async () => {
    const correlation = (await owner.query("SELECT gen_random_uuid() id")).rows[0].id as string;
    await owner.query(
      "INSERT INTO audit_events(scope,organisation_id,actor_user_id,action,target_type,target_id,metadata) VALUES('organisation',$1,$2,'organisation.fixture','organisation',$1,$3::jsonb)",
      [orgB, ordinaryId, JSON.stringify({ requestId: correlation, reasonCode: "PRIVATE_REASON" })],
    );
    const res = await get(
      `/audit?action=organisation.fixture&organisationId=${orgB}&scope=organisation`,
    ).expect(200);
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0]).toMatchObject({
      requestId: correlation,
      actorUserId: ordinaryId,
      organisationId: orgB,
    });
    expect(JSON.stringify(res.body)).not.toContain("PRIVATE_REASON");
    expect(res.body.items[0].metadata).toBeUndefined();
    expect((await get("/audit?action=event.absent").expect(200)).body.items).toEqual([]);
  });
  it("audits sensitive report reads with server request IDs, and fails closed if receipt persistence fails", async () => {
    const result = await get("/users").set("X-Request-ID", "attacker-controlled").expect(200);
    const audit = (
      await owner.query(
        "SELECT metadata FROM audit_events WHERE actor_user_id=$1 AND action='admin.report.read' ORDER BY occurred_at DESC LIMIT 1",
        [operatorId],
      )
    ).rows[0];
    expect(audit.metadata.requestId).toBe(result.headers["x-request-id"]);
    await owner.query(
      "CREATE FUNCTION public.fail_report_receipt() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action='admin.report.read' THEN RAISE EXCEPTION 'test only'; END IF; RETURN NEW; END $$; CREATE TRIGGER fail_report_receipt BEFORE INSERT ON audit_events FOR EACH ROW EXECUTE FUNCTION public.fail_report_receipt()",
    );
    try {
      await get("/overview").expect(500);
    } finally {
      await owner.query(
        "DROP TRIGGER fail_report_receipt ON audit_events; DROP FUNCTION public.fail_report_receipt()",
      );
    }
  });
  it("keeps direct tenant RLS, reporting function permissions and role isolation intact", async () => {
    await get(`/organisations?q=${orgB}`).expect(200);
    await request(app).get(`/api/v1/organisations/${orgB}`).set("Cookie", cookie).expect(404);
    await expect(runtime.pool.query("SET ROLE faip_reporting")).rejects.toMatchObject({
      code: "42501",
    });
    await expect(
      identityDatabase.pool.query(
        "SELECT public.faip_admin_report('users','{}',gen_random_uuid())",
      ),
    ).rejects.toMatchObject({ code: "42501" });
    await expect(
      runtime.pool.query("SELECT public.faip_admin_report('users','{}',gen_random_uuid())"),
    ).rejects.toMatchObject({ code: "42501" });
    await rawContext(ordinaryId, "", async (client) => {
      await client.query("SELECT set_config('app.admin_authenticated_at',now()::text,true)");
      await expect(
        client.query("SELECT public.faip_admin_report('users','{}',gen_random_uuid())"),
      ).rejects.toMatchObject({ code: "42501" });
    });
    const row = (
      await owner.query(
        "SELECT rolcanlogin,rolsuper,rolbypassrls,rolcreaterole,rolcreatedb FROM pg_roles WHERE rolname='faip_reporting'",
      )
    ).rows[0];
    expect(Object.values(row)).toEqual([false, false, false, false, false]);
  });
  it("returns live health with unavailable monitoring counters and version only", async () => {
    const { body } = await get("/health").expect(200);
    expect(body).toMatchObject({
      api: "ok",
      database: "ok",
      monitoring: "not_configured",
      recentErrorCount: null,
      mfaImplemented: true,
      mutationsEnabled: false,
    });
    expect(JSON.stringify(body)).not.toContain("postgres");
  });
});

describe("Phase 6.1 maintained MFA lifecycle and complete journey", () => {
  const origin = "http://localhost:5173";
  const email = "mfa-security@faip.example",
    peer = "mfa-peer@faip.example";
  let app: ReturnType<typeof createApp>,
    uid: string,
    jar = "",
    peerJar = "",
    oldPasswordSession = "";
  let password = "MFA-security-password-2026!",
    key: Uint8Array,
    backup: string[],
    pending: string;
  const mails: AuthMail[] = [];
  function merge(previous: string, res: { headers: Record<string, unknown> }) {
    const cookies = new Map(
      previous
        .split("; ")
        .filter(Boolean)
        .map((pair) => {
          const at = pair.indexOf("=");
          return [pair.slice(0, at), pair.slice(at + 1)];
        }),
    );
    for (const header of (res.headers["set-cookie"] as string[]) ?? []) {
      const pair = header.split(";")[0]!,
        at = pair.indexOf("="),
        name = pair.slice(0, at),
        value = pair.slice(at + 1);
      if (value) cookies.set(name, value);
      else cookies.delete(name);
    }
    return [...cookies].map(([name, value]) => `${name}=${value}`).join("; ");
  }
  const post = (path: string, body: Record<string, unknown>, cookie = jar) =>
    request(app).post(path).set("Origin", origin).set("Cookie", cookie).send(body);
  const get = (path: string, cookie = jar) => request(app).get(path).set("Cookie", cookie);
  async function verify() {
    const response = await post("/api/auth/two-factor/verify-totp", {
      code: await createOTP(key).totp(),
    }).expect(200);
    jar = merge(jar, response);
    return response;
  }
  async function expectAdminAccessAfterMfa() {
    const mfa = await get("/api/v1/security/mfa").expect(200);
    expect(mfa.body).toMatchObject({ enabled: true, platformAdministrator: true });
    expect(mfa.body.verifiedAt).toEqual(expect.any(String));
    const access = await get("/api/v1/admin/access");
    expect(
      access.status,
      `Admin access denied with ${access.body?.error?.code ?? "unknown error"} after a current MFA proof`,
    ).toBe(200);
    expect(access.body).toMatchObject({ platformAdministrator: true, mfaImplemented: true });
  }
  async function challenge() {
    const response = await post("/api/auth/sign-in/email", { email, password }, "").expect(200);
    expect(response.body.twoFactorRedirect).toBe(true);
    jar = merge("", response);
    return jar;
  }
  beforeAll(async () => {
    const env = validateServerEnv({
      NODE_ENV: "test",
      DATABASE_URL: runtimeUrl,
      AUTH_DATABASE_URL: identityUrl,
      AUTH_PROVIDER: "better-auth",
      AUTH_BASE_URL: origin,
      FRONTEND_ORIGIN: origin,
      BETTER_AUTH_SECRET: randomBytes(48).toString("hex"),
      LOG_LEVEL: "silent",
    });
    const auth = createAuthentication(
      env,
      identityDatabase,
      {
        async send(m) {
          mails.push(m);
        },
      },
      createLogger("silent"),
    );
    app = createApp({
      env,
      database: runtime,
      authIntegration: auth,
      mailer: {
        async send(message) {
          mails.push(message);
        },
      },
    });
    for (const address of [email, peer]) {
      await post(
        "/api/auth/sign-up/email",
        {
          privacyAccepted: true,
          name: address === email ? "MFA Operator" : "MFA Peer",
          email: address,
          password,
          callbackURL: `${origin}/verify-email`,
        },
        "",
      ).expect(200);
      await post(
        "/api/auth/verify-email-code",
        {
          email: address,
          code: mails.filter((m) => m.to === address && m.kind === "verification").at(-1)?.code,
        },
        "",
      ).expect(200);
      const logged = await post("/api/auth/sign-in/email", { email: address, password }, "").expect(
        200,
      );
      if (address === email) {
        jar = merge("", logged);
        uid = (await owner.query("SELECT id FROM users WHERE email=$1", [email])).rows[0].id;
      } else peerJar = merge("", logged);
      const activeJar = address === email ? jar : peerJar;
      const profile = (await get("/api/v1/me/profile", activeJar).expect(200)).body;
      await request(app)
        .patch("/api/v1/me/profile")
        .set("Origin", origin)
        .set("Cookie", activeJar)
        .send({
          fullName: address === email ? "MFA Operator" : "MFA Peer",
          jobTitle: "Engineer",
          discipline: "Flow Assurance Engineering",
          country: "Nigeria",
          experienceRange: "",
          intendedUse: "engineering",
          companyName: "",
          professionalMembership: "",
          expectedVersion: profile.version,
        })
        .expect(200);
      await post("/api/v1/me/profile/complete", {}, activeJar).expect(200);
    }
    await owner.query(
      "INSERT INTO platform_administrators(user_id,reason_code) VALUES($1,'SECURITY_TEST')",
      [uid],
    );
    oldPasswordSession = jar;
    jar = merge("", await post("/api/auth/sign-in/email", { email, password }, "").expect(200));
  }, 20000);
  beforeEach(async () => {
    await owner.query("DELETE FROM auth_rate_limits");
  });
  it("registers/verifies/signs in, creates workspaces, invites/accepts and checks roles/tenant isolation", async () => {
    const first = (await post("/api/v1/organisations", { name: "Security Journey A" }).expect(201))
      .body.organisationId;
    const second = (await post("/api/v1/organisations", { name: "Security Journey B" }).expect(201))
      .body.organisationId;
    await post(`/api/v1/organisations/${first}/invitations`, {
      email: peer,
      role: "viewer",
    }).expect(201);
    const url = new URL(mails.filter((m) => m.kind === "invitation" && m.to === peer).at(-1)!.url),
      token = new URLSearchParams(url.hash.slice(1)).get("token")!;
    await post("/api/v1/invitations/accept", { organisationId: first, token }, peerJar).expect(200);
    expect(
      (await get("/api/v1/me/organisations")).body.items.map((r: { id: string }) => r.id),
    ).toEqual(expect.arrayContaining([first, second]));
    await get(`/api/v1/organisations/${first}/workspace`).expect(200);
    await get(`/api/v1/organisations/${second}/workspace`).expect(200);
    expect(
      (await get(`/api/v1/organisations/${first}/workspace`, peerJar)).body.membership.role,
    ).toBe("viewer");
    await get(`/api/v1/organisations/${second}/workspace`, peerJar).expect(404);
    await post(
      `/api/v1/organisations/${first}/invitations`,
      { email: "forged@faip.example", role: "admin" },
      peerJar,
    ).expect(403);
  });
  it("requires session-specific MFA even for an explicitly granted operator", async () => {
    expect((await get("/api/v1/admin/access").expect(403)).body.error.code).toBe("MFA_REQUIRED");
    await request(app)
      .get("/api/v1/admin/access")
      .set("Cookie", jar)
      .set("X-MFA-Verified", "true")
      .expect(403);
    await expect(
      runtime.pool.query(
        "INSERT INTO auth_mfa_sessions(session_id,user_id,method) VALUES(gen_random_uuid(),$1,'totp')",
        [uid],
      ),
    ).rejects.toMatchObject({ code: "42501" });
    await expect(
      runtime.pool.query("SELECT secret,backup_codes FROM auth_two_factors"),
    ).rejects.toMatchObject({ code: "42501" });
  });
  it("requires password/CSRF and rejects email OTP, trust-device and secret retrieval endpoints", async () => {
    await post("/api/auth/two-factor/enable", { password: "wrong" }).expect(400);
    await post("/api/auth/two-factor/enable", { password, method: "otp" }).expect(400);
    await request(app)
      .post("/api/auth/two-factor/enable")
      .set("Cookie", jar)
      .send({ password })
      .expect(403);
    await post("/api/auth/two-factor/get-totp-uri", { password }).expect(404);
    await post("/api/auth/two-factor/view-backup-codes", {}).expect(404);
    await post("/api/auth/two-factor/verify-totp", { code: "000000", trustDevice: true }).expect(
      400,
    );
  });
  it("creates encrypted TOTP and recovery storage but does not elevate pending enrolment", async () => {
    const enrolled = await post("/api/auth/two-factor/enable", { password, method: "totp" }).expect(
      200,
    );
    key = base32.decode(new URL(enrolled.body.totpURI).searchParams.get("secret")!);
    backup = enrolled.body.backupCodes;
    const row = (
      await owner.query(
        "SELECT secret,backup_codes,verified FROM auth_two_factors WHERE user_id=$1",
        [uid],
      )
    ).rows[0];
    expect(row.verified).toBe(false);
    expect(row.secret.includes(new TextDecoder().decode(key))).toBe(false);
    expect(backup.some((code) => row.backup_codes.includes(code))).toBe(false);
    expect((await get("/api/v1/security/mfa")).body.enabled).toBe(false);
    await get("/api/v1/admin/users").expect(403);
    await post("/api/auth/two-factor/verify-backup-code", { code: backup[0] }).expect(503);
    expect(
      (await owner.query("SELECT count(*)::int n FROM auth_mfa_sessions WHERE user_id=$1", [uid]))
        .rows[0].n,
    ).toBe(0);
  });
  it("confirms TOTP, rotates the session and creates proof without leaking the token", async () => {
    const response = await verify();
    expect(response.body.token).toBeUndefined();
    expect(response.body.session).toBeUndefined();
    expect((await get("/api/v1/security/mfa")).body).toMatchObject({
      enabled: true,
      platformAdministrator: true,
    });
    await get("/api/v1/admin/access").expect(200);
    await get("/api/v1/me", oldPasswordSession).expect(401);
    const ciphertext = (
      await owner.query("SELECT secret FROM auth_two_factors WHERE user_id=$1", [uid])
    ).rows[0].secret;
    expect(JSON.stringify((await get("/api/v1/admin/audit")).body).includes(ciphertext)).toBe(
      false,
    );
  });
  it("requires the second factor after password sign-in and consumes the challenge once", async () => {
    pending = await challenge();
    await get("/api/v1/me").expect(401);
    await get("/api/v1/admin/access").expect(401);
    await verify();
    await expectAdminAccessAfterMfa();
    await post(
      "/api/auth/two-factor/verify-totp",
      { code: await createOTP(key).totp() },
      pending,
    ).expect(401);
  });
  it("expires login MFA challenges without creating proof", async () => {
    await challenge();
    await owner.query(
      "UPDATE auth_verifications SET expires_at=now()-interval '1 minute' WHERE value=$1",
      [uid],
    );
    await post("/api/auth/two-factor/verify-totp", { code: await createOTP(key).totp() }).expect(
      401,
    );
    await challenge();
    await verify();
  });
  it("consumes one recovery code once under concurrent attempts and revokes other sessions", async () => {
    const previous = jar;
    await challenge();
    const responses = await Promise.all([
      post("/api/auth/two-factor/verify-backup-code", { code: backup[1] }),
      post("/api/auth/two-factor/verify-backup-code", { code: backup[1] }),
    ]);
    expect(responses.filter((r) => r.status === 200)).toHaveLength(1);
    expect(responses.every((r) => [200, 401, 409].includes(r.status))).toBe(true);
    jar = merge(
      jar,
      responses.find((r) => r.status === 200)!,
    );
    await post("/api/auth/two-factor/verify-backup-code", { code: backup[1] }).expect(401);
    await get("/api/v1/me", previous).expect(401);
    await get("/api/v1/admin/access").expect(200);
  });
  it("fails closed on stale MFA and allows a library verified step-up", async () => {
    await owner.query(
      "UPDATE auth_mfa_sessions SET verified_at=now()-interval '6 minutes' WHERE user_id=$1",
      [uid],
    );
    expect((await get("/api/v1/admin/access").expect(403)).body.error.code).toBe("MFA_REQUIRED");
    await challenge();
    await verify();
    await expectAdminAccessAfterMfa();
    const result = await post("/api/v1/admin/users", {}).expect(403);
    expect(result.body.error.code).toBe("ADMIN_MUTATIONS_DISABLED");
  });
  it("enforces persisted MFA request limits without refreshing proof on failures", async () => {
    let wrong = "000000";
    if (wrong === (await createOTP(key).totp())) wrong = "111111";
    const before = (
      await owner.query("SELECT verified_at FROM auth_mfa_sessions WHERE user_id=$1", [uid])
    ).rows[0].verified_at;
    for (let i = 0; i < 10; i++)
      await post("/api/auth/two-factor/verify-totp", { code: wrong }).expect(401);
    await post("/api/auth/two-factor/verify-totp", { code: wrong }).expect(429);
    expect(
      (await owner.query("SELECT verified_at FROM auth_mfa_sessions WHERE user_id=$1", [uid]))
        .rows[0].verified_at,
    ).toEqual(before);
  });
  it("password reset invalidates sessions but cannot remove or bypass MFA", async () => {
    const previous = jar;
    await post("/api/auth/request-password-reset", {
      email,
      redirectTo: `${origin}/reset-password`,
    }).expect(200);
    const token = new URL(
      mails.filter((m) => m.kind === "reset" && m.to === email).at(-1)!.url,
    ).pathname
      .split("/")
      .at(-1)!;
    password = "New-MFA-security-password-2026!";
    await post("/api/auth/reset-password", { token, newPassword: password }).expect(200);
    await get("/api/v1/me", previous).expect(401);
    expect(
      (await owner.query("SELECT two_factor_enabled FROM users WHERE id=$1", [uid])).rows[0]
        .two_factor_enabled,
    ).toBe(true);
    await challenge();
    await verify();
  });
  it("requires fresh MFA/password for recovery-code rotation and invalidates old codes", async () => {
    await post("/api/auth/two-factor/generate-backup-codes", { password: "wrong" }).expect(400);
    const replacement = await post("/api/auth/two-factor/generate-backup-codes", {
      password,
    }).expect(200);
    await post("/api/auth/two-factor/verify-backup-code", { code: backup[2] }).expect(401);
    backup = replacement.body.backupCodes;
    expect(backup.length).toBe(10);
  });
  it("denies suspended-account MFA actions and expires password freshness independently", async () => {
    await owner.query("UPDATE users SET status='suspended' WHERE id=$1", [uid]);
    await post("/api/auth/two-factor/generate-backup-codes", { password }).expect(401);
    await owner.query("UPDATE users SET status='active' WHERE id=$1", [uid]);
    await owner.query(
      "UPDATE auth_sessions SET created_at=now()-interval '6 minutes' WHERE user_id=$1",
      [uid],
    );
    await post("/api/auth/two-factor/generate-backup-codes", { password }).expect(403);
    await owner.query("UPDATE auth_sessions SET created_at=now() WHERE user_id=$1", [uid]);
  });
  it("rejects overprivileged runtime and identity database roles at readiness", async () => {
    await owner.query("GRANT faip_auth TO faip_test_app");
    try {
      await expect(checkDatabase(runtime)).rejects.toThrow("Unsafe runtime");
    } finally {
      await owner.query("REVOKE faip_auth FROM faip_test_app");
    }
    await owner.query("GRANT SELECT(id) ON organisations TO faip_test_auth");
    try {
      await expect(checkIdentityDatabase(identityDatabase)).rejects.toThrow("Unsafe identity");
    } finally {
      await owner.query("REVOKE SELECT(id) ON organisations FROM faip_test_auth");
    }
    await checkDatabase(runtime);
    await checkIdentityDatabase(identityDatabase);
  });
  it("revokes MFA and all sessions, then leaves the platform grant fail-closed", async () => {
    await owner.query(
      "UPDATE auth_mfa_sessions SET verified_at=now()-interval '6 minutes' WHERE user_id=$1",
      [uid],
    );
    await post("/api/auth/two-factor/disable", { password }).expect(403);
    await verify();
    const previous = jar;
    await post("/api/auth/two-factor/disable", { password }).expect(200);
    await get("/api/v1/me", previous).expect(401);
    expect(
      (await owner.query("SELECT count(*)::int n FROM auth_two_factors WHERE user_id=$1", [uid]))
        .rows[0].n,
    ).toBe(0);
    const signed = await post("/api/auth/sign-in/email", { email, password }, "").expect(200);
    jar = merge("", signed);
    expect((await get("/api/v1/admin/access").expect(403)).body.error.code).toBe("MFA_REQUIRED");
    await post("/api/auth/sign-out", {}).expect(200);
    await get("/api/v1/me").expect(401);
  });
});

describe("Phase 7A subscription and seat foundation", () => {
  const origin = "http://localhost:5173";
  const free = "70a00000-0000-4000-8000-000000000001",
    pro = "70a00000-0000-4000-8000-000000000002";
  let app: ReturnType<typeof createApp>, org: string;
  const fresh = (userId = userA): AuthenticatedIdentity => ({
    ...identity(userId),
    authenticatedAt: new Date().toISOString(),
  });
  const configure = (planVersionId = pro, seatQuantity = 2, expectedVersion = 0, userId = userA) =>
    request(app)
      .post(`/api/v1/organisations/${org}/subscription/configure`)
      .set("Origin", origin)
      .set("X-Test-User", userId)
      .send({ planVersionId, seatQuantity, expectedVersion });
  beforeAll(async () => {
    app = createApp({
      database: runtime,
      env: validateServerEnv({
        NODE_ENV: "test",
        DATABASE_URL: runtimeUrl,
        FRONTEND_ORIGIN: origin,
        LOG_LEVEL: "silent",
      }),
      authentication: {
        async resolveIdentity(req) {
          const id = req.headers["x-test-user"];
          return typeof id === "string" ? fresh(id) : null;
        },
      },
    });
  });
  beforeEach(async () => {
    org = (await owner.query("INSERT INTO organisations(name) VALUES('Billing test') RETURNING id"))
      .rows[0].id;
    await owner.query(
      "INSERT INTO organisation_memberships(organisation_id,user_id,role,status,accepted_at) VALUES($1,$2,'owner','active',now())",
      [org, userA],
    );
  });
  it("publishes real plans without invented prices and validates strict requests", async () => {
    const plans = await request(app).get("/api/v1/plans").set("X-Test-User", userA).expect(200);
    expect(plans.body.plans).toHaveLength(3);
    expect(plans.body.paymentsEnabled).toBe(false);
    await configure(pro, 1).expect(409);
    await configure(free, 2).expect(409);
    await request(app)
      .post(`/api/v1/organisations/${org}/subscription/configure`)
      .set("Origin", origin)
      .set("X-Test-User", userA)
      .send({ planVersionId: pro, seatQuantity: 2, expectedVersion: 0, status: "active" })
      .expect(422);
    await request(app).get("/api/v1/plans").expect(401);
  });
  it("creates a free individual evaluation and keeps engineering gated", async () => {
    const result = await configure(free, 1).expect(200);
    expect(result.body.subscription.status).toBe("free");
    expect(result.body.seats).toMatchObject({ allocated: 1, available: 0, activeMembers: 1 });
    const ent = await request(app)
      .get(`/api/v1/organisations/${org}/entitlements`)
      .set("X-Test-User", userA)
      .expect(200);
    expect(
      ent.body.decisions.find((d: { feature: string }) => d.feature === "predictions.execute"),
    ).toMatchObject({ allowed: false, reason: "model_validation_required" });
    expect(
      ent.body.decisions.find((d: { feature: string }) => d.feature === "assessments.write")
        .allowed,
    ).toBe(false);
  });
  it("keeps paid selections pending and prevents stale concurrent changes", async () => {
    const responses = await Promise.all([configure(), configure()]);
    expect(responses.map((r) => r.status).sort()).toEqual([200, 409]);
    const value = responses.find((r) => r.status === 200)!.body;
    expect(value.subscription.status).toBe("pending_activation");
    await configure(pro, 3, 1).expect(200);
    await configure(pro, 2, 1).expect(409);
  });
  it("denies cross tenant reads, writes and direct runtime activation", async () => {
    await configure().expect(200);
    await request(app)
      .get(`/api/v1/organisations/${org}/subscription`)
      .set("X-Test-User", userB)
      .expect(404);
    await configure(pro, 2, 1, userB).expect(404);
    await rejectsCode(
      runtime.pool.query(
        "UPDATE organisation_subscriptions SET status='active' WHERE organisation_id=$1",
        [org],
      ),
      "42501",
    );
    expect((await runtime.pool.query("SELECT * FROM organisation_subscriptions")).rowCount).toBe(0);
    await request(app).get("/api/v1/admin/subscriptions").set("X-Test-User", userA).expect(403);
  });
  it("returns a minimal subscription summary to members and restricts seat details to owners", async () => {
    await owner.query(
      "INSERT INTO organisation_memberships(organisation_id,user_id,role,status,accepted_at) VALUES($1,$2,'viewer','active',now())",
      [org, userB],
    );
    await configure();
    const summary = await request(app)
      .get(`/api/v1/organisations/${org}/subscription-summary`)
      .set("X-Test-User", userB)
      .expect(200);
    expect(summary.body).toEqual({
      subscription: { planCode: "professional_team", status: "pending_activation" },
      canManage: false,
      paymentsEnabled: false,
    });
    expect(summary.body).not.toHaveProperty("seats");
    await request(app)
      .get(`/api/v1/organisations/${org}/subscription`)
      .set("X-Test-User", userB)
      .expect(403);
    await request(app)
      .get(`/api/v1/organisations/${org}/seats`)
      .set("X-Test-User", userB)
      .expect(403);
  });
  it("allocates and releases seats with membership changes and denies shrinking below occupancy", async () => {
    await configure().expect(200);
    await owner.query(
      "SELECT set_config('app.user_id',$1,false),set_config('app.organisation_id',$2,false)",
      [userA, org],
    );
    await owner.query(
      "INSERT INTO organisation_memberships(organisation_id,user_id,role,status,accepted_at) VALUES($1,$2,'viewer','active',now())",
      [org, userB],
    );
    expect((await configure(pro, 2, 1).expect(200)).body.seats.allocated).toBe(2);
    await configure(free, 1, 2).expect(409);
    await owner.query(
      "UPDATE organisation_memberships SET status='removed' WHERE organisation_id=$1 AND user_id=$2",
      [org, userB],
    );
    expect((await configure(free, 1, 2).expect(200)).body.seats.allocated).toBe(1);
    const events = await owner.query("SELECT action FROM audit_events WHERE organisation_id=$1", [
      org,
    ]);
    expect(events.rows.map((r) => r.action)).toEqual(
      expect.arrayContaining([
        "subscription.configured",
        "subscription.seat_allocated",
        "subscription.seat_released",
      ]),
    );
  });
  it("serializes real simultaneous membership allocation at capacity", async () => {
    await configure().expect(200);
    const clients = [
      new pg.Client({ connectionString: ownerUrl }),
      new pg.Client({ connectionString: ownerUrl }),
    ];
    const results = await Promise.all(
      clients.map(async (client, index) => {
        await client.connect();
        try {
          await client.query("BEGIN");
          await client.query(
            "SELECT set_config('app.user_id',$1,true),set_config('app.organisation_id',$2,true)",
            [userA, org],
          );
          await client.query(
            "INSERT INTO organisation_memberships(organisation_id,user_id,role,status,accepted_at) VALUES($1,$2,'viewer','active',now())",
            [org, index === 0 ? userB : suspendedUser],
          );
          await client.query("COMMIT");
          return "ok";
        } catch (error) {
          await client.query("ROLLBACK");
          return (error as { code: string }).code;
        } finally {
          await client.end();
        }
      }),
    );
    expect(results.sort()).toEqual(["P0003", "ok"]);
    expect(
      (
        await owner.query(
          "SELECT count(*)::int n FROM subscription_seat_allocations WHERE organisation_id=$1",
          [org],
        )
      ).rows[0].n,
    ).toBe(2);
  });
  it("cancels only configurable states, audits and requires a new version", async () => {
    await configure().expect(200);
    const result = await request(app)
      .post(`/api/v1/organisations/${org}/subscription/cancel`)
      .set("Origin", origin)
      .set("X-Test-User", userA)
      .send({ expectedVersion: 1 })
      .expect(200);
    expect(result.body.subscription.status).toBe("cancelled");
    await configure(pro, 2, 2).expect(200);
    await owner.query(
      "UPDATE organisation_subscriptions SET status='active' WHERE organisation_id=$1",
      [org],
    );
    await configure(pro, 3, 3).expect(409);
    await rejectsCode(
      owner.query(
        "UPDATE organisation_subscriptions SET status='pending_activation' WHERE organisation_id=$1",
        [org],
      ),
      "P0003",
    );
  });
  it("reserves no pending invitation seats and rolls back acceptance when full", async () => {
    await configure(free, 1).expect(200);
    const digest = randomBytes(32).toString("hex");
    const invitation = (
      await owner.query(
        "INSERT INTO organisation_invitations(organisation_id,email,invited_by_user_id,role,token_digest,expires_at) VALUES($1,'b@faip.example',$2,'viewer',$3,now()+interval '1 day') RETURNING id",
        [org, userA, digest],
      )
    ).rows[0].id;
    const before = await request(app)
      .get(`/api/v1/organisations/${org}/subscription`)
      .set("X-Test-User", userA)
      .expect(200);
    expect(before.body.seats).toMatchObject({ allocated: 1, pendingInvitations: 1 });
    await expect(
      withIdentity(
        runtime,
        fresh(userB),
        (db) => db.execute(sql`select public.faip_accept_invitation(${org}::uuid,${digest})`),
        true,
      ),
    ).rejects.toThrow();
    expect(
      (await owner.query("SELECT status FROM organisation_invitations WHERE id=$1", [invitation]))
        .rows[0].status,
    ).toBe("pending");
    await configure(pro, 2, 1).expect(200);
    await withIdentity(
      runtime,
      fresh(userB),
      (db) => db.execute(sql`select public.faip_accept_invitation(${org}::uuid,${digest})`),
      true,
    );
    expect(
      (
        await request(app)
          .get(`/api/v1/organisations/${org}/subscription`)
          .set("X-Test-User", userA)
          .expect(200)
      ).body.seats.allocated,
    ).toBe(2);
    await configure(pro, 3, 2, userB).expect(403);
  });
});

describe("Paddle sandbox restricted payment boundary", () => {
  let payments: Database,
    app: ReturnType<typeof createApp>,
    uid: string,
    session: string,
    org: string;
  let currentIdentity: AuthenticatedIdentity;
  let last: BillingCommand | undefined;
  let executed = 0,
    failCommand = false;
  const transactionMap = new Map<string, VerifiedPayment>(),
    agreementMap = new Map<string, VerifiedAgreement>();
  const ref = (prefix: string) => prefix + "_" + randomBytes(13).toString("hex");
  const adapter: BillingAdapter = {
    async checkCatalog() {},
    async preview() {
      return { currency: "USD", subtotal: 1000, tax: 100, total: 1100 };
    },
    async recovery() {
      return "https://sandbox-customer-portal.paddle.com/test-fixture";
    },
    async transactionState(id) {
      const p = transactionMap.get(id);
      if (!p) throw new Error("unverified");
      return { status: p.status, operationId: p.operationId };
    },
    async verify(body, signature) {
      if (signature !== "test-fixture") throw new Error("invalid");
      return JSON.parse(body.toString());
    },
    async execute(command) {
      executed++;
      last = command;
      if (failCommand) throw new Error("ambiguous provider failure");
      return { transactionId: command.kind === "checkout" ? ref("txn") : null };
    },
    async payment(id) {
      const value = transactionMap.get(id);
      if (!value) throw new Error("not yet verified");
      return value;
    },
    async agreement(id) {
      const value = agreementMap.get(id);
      if (!value) throw new Error("unmapped");
      return value;
    },
    async transactionIds(id) {
      return [...transactionMap.values()].filter((p) => p.subscriptionId === id).map((p) => p.id);
    },
    async adjustmentTransaction(id) {
      return id.replace("adj_", "txn_");
    },
    async findCheckout(id) {
      return [...transactionMap.values()].find((p) => p.operationId === id)?.id ?? null;
    },
  };
  const origin = "http://localhost:5173";
  const get = (path: string) => request(app).get(`/api/v1/organisations/${org}${path}`);
  const post = (path: string, body: object) =>
    request(app).post(`/api/v1/organisations/${org}${path}`).set("Origin", origin).send(body);
  const checkout = () =>
    post("/billing/checkout", {
      interval: "month",
      seats: 2,
      expectedVersion: 0,
      requestId: crypto.randomUUID(),
    });
  const bill = async (seats = 2) => {
    const op = (await checkout().expect(200)).body.operationId;
    await runSandboxCycle({ database: payments, adapter });
    const row = (
      await owner.query("select transaction_id from sandbox_billing_operations where id=$1", [op])
    ).rows[0];
    const sub = ref("sub"),
      now = Date.now();
    const payment: VerifiedPayment = {
      id: row.transaction_id,
      subscriptionId: sub,
      customerId: ref("ctm"),
      operationId: op,
      status: "completed",
      currency: "USD",
      seats,
      interval: "month",
      subtotal: 4000,
      tax: 400,
      total: 4400,
      refunded: 0,
      periodStart: new Date(now - 60000).toISOString(),
      periodEnd: new Date(now + 86400000 * 30).toISOString(),
    };
    transactionMap.set(payment.id, payment);
    agreementMap.set(sub, {
      id: sub,
      status: "active",
      updatedAt: new Date().toISOString(),
      cancelAt: null,
    });
    await reconcileSandbox({ database: payments, adapter });
    return payment;
  };
  const legacyIncrease = async (seats = 3, maximumChargeMinor = 2000, state = "accepted") => {
    return (
      await owner.query(
        "insert into sandbox_billing_operations(organisation_id,request_id,kind,seats,interval,maximum_charge_minor,state) values($1,$2,'increase',$3,'month',$4,$5) returning id",
        [org, crypto.randomUUID(), seats, maximumChargeMinor, state],
      )
    ).rows[0].id as string;
  };
  beforeAll(async () => {
    const password = randomBytes(32).toString("hex");
    const stmt = await owner.query(
      "select format('CREATE ROLE faip_test_payments LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD %L',$1::text) statement",
      [password],
    );
    await owner.query(stmt.rows[0].statement);
    await owner.query("grant faip_payments to faip_test_payments");
    const url = new URL(ownerUrl);
    url.username = "faip_test_payments";
    url.password = password;
    payments = createDatabase(url.toString(), 3);
    uid = (
      await owner.query(
        "insert into users(email,display_name,email_verified_at,two_factor_enabled) values('sandbox-owner@faip.example','Sandbox Owner',now(),true) returning id",
      )
    ).rows[0].id;
    session = (
      await owner.query(
        "insert into auth_sessions(user_id,token,expires_at) values($1,$2,now()+interval '1 day') returning id",
        [uid, randomBytes(32).toString("hex")],
      )
    ).rows[0].id;
    await owner.query(
      "insert into auth_two_factors(user_id,secret,backup_codes,verified) values($1,'test-ciphertext','test-ciphertext',true)",
      [uid],
    );
    await owner.query(
      "insert into auth_mfa_sessions(session_id,user_id,method) values($1,$2,'totp')",
      [session, uid],
    );
    const env = validateServerEnv({
      NODE_ENV: "test",
      DATABASE_URL: runtimeUrl,
      FRONTEND_ORIGIN: origin,
      LOG_LEVEL: "silent",
      BILLING_ENABLED: "true",
      PADDLE_API_KEY: "pdl_sdbx_apikey_test_fixture",
      PADDLE_CLIENT_TOKEN: "test_fixture",
      PADDLE_MONTHLY_PRICE_ID: "pri_" + "a".repeat(26),
      PADDLE_ANNUAL_PRICE_ID: "pri_" + "b".repeat(26),
      PADDLE_WEBHOOK_SECRET: "fixture-secret-".repeat(4),
      BILLING_DATABASE_URL: url.toString(),
    });
    app = createApp({
      env,
      database: runtime,
      authentication: {
        async resolveIdentity() {
          return currentIdentity;
        },
      },
      sandboxIntegration: { database: payments, adapter },
    });
  });
  afterAll(async () => {
    await payments?.close();
  });
  beforeEach(async () => {
    transactionMap.clear();
    agreementMap.clear();
    executed = 0;
    failCommand = false;
    await owner.query("update auth_sessions set created_at=now() where id=$1", [session]);
    await owner.query("update auth_mfa_sessions set verified_at=now() where session_id=$1", [
      session,
    ]);
    currentIdentity = {
      userId: uid,
      sessionId: session,
      expiresAt: new Date(Date.now() + 60000).toISOString(),
      authenticatedAt: new Date().toISOString(),
      mfaEnabled: true,
      mfaVerifiedAt: new Date().toISOString(),
    };
    org = (
      await owner.query(
        "insert into organisations(name) values('Paddle sandbox test') returning id",
      )
    ).rows[0].id;
    await owner.query(
      "insert into organisation_memberships(organisation_id,user_id,role,status,accepted_at) values($1,$2,'owner','active',now())",
      [org, uid],
    );
    await owner.query(
      "insert into platform_administrators(user_id,reason_code) values($1,'ISOLATED_QA') on conflict(user_id) do update set revoked_at=null,reason_code='ISOLATED_QA'",
      [uid],
    );
  });
  it("denies sandbox diagnostics to a corporate owner without platform administrator access", async () => {
    await owner.query(
      "insert into organisation_memberships(organisation_id,user_id,role,status,accepted_at) values($1,$2,'owner','active',now())",
      [org, userB],
    );
    const platformOwner = currentIdentity;
    currentIdentity = {
      ...platformOwner,
      userId: userB,
    };
    await get("/billing").expect(403);
    currentIdentity = platformOwner;
    await get("/billing").expect(200);
  });
  it("uses a restricted service principal and denies runtime financial writes/verification calls", async () => {
    await checkPaymentsDatabase(payments);
    await rejectsCode(
      runtime.pool.query("select public.faip_sandbox_apply($1::jsonb)", ["{}"]),
      "42501",
    );
    await rejectsCode(
      runtime.pool.query(
        "insert into sandbox_billing_accounts(organisation_id,interval,seats) values($1,'month',2)",
        [org],
      ),
      "42501",
    );
    await rejectsCode(payments.pool.query("select token from auth_sessions"), "42501");
    await expect(checkPaymentsDatabase(runtime)).rejects.toThrow();
  });
  it("pins prices, rejects client money/invalid seats and requires real session-bound MFA", async () => {
    await post("/billing/checkout", {
      interval: "month",
      seats: 1,
      expectedVersion: 0,
      requestId: crypto.randomUUID(),
    }).expect(422);
    await post("/billing/checkout", {
      interval: "month",
      seats: 2,
      expectedVersion: 0,
      requestId: crypto.randomUUID(),
      amount: 1,
    }).expect(422);
    currentIdentity.mfaEnabled = false;
    await checkout().expect(403);
    currentIdentity.mfaEnabled = true;
    await owner.query(
      "update auth_mfa_sessions set verified_at=now()-interval '6 minutes' where session_id=$1",
      [session],
    );
    await checkout().expect(403);
  });
  it("keeps checkout pending and serializes duplicate idempotent requests", async () => {
    const input = {
      interval: "month",
      seats: 2,
      expectedVersion: 0,
      requestId: crypto.randomUUID(),
    };
    const [a, b] = await Promise.all([
      post("/billing/checkout", input),
      post("/billing/checkout", input),
    ]);
    expect([a.status, b.status]).toEqual([200, 200]);
    expect(a.body.operationId).toBe(b.body.operationId);
    await Promise.all([
      runSandboxCycle({ database: payments, adapter }),
      runSandboxCycle({ database: payments, adapter }),
    ]);
    expect(executed).toBe(1);
    expect(last?.seats).toBe(2);
    expect((await get("/billing").expect(200)).body.agreement.status).toBe("pending_activation");
  });
  it("activates only after read-back and keeps model predictions blocked", async () => {
    await bill();
    expect((await get("/billing").expect(200)).body.agreement.status).toBe("active");
    const decisions = (await get("/entitlements").expect(200)).body.decisions;
    expect(
      decisions.find((d: { feature: string }) => d.feature === "assessments.write").allowed,
    ).toBe(true);
    expect(
      decisions.find((d: { feature: string }) => d.feature === "predictions.execute").allowed,
    ).toBe(false);
    await post("/subscription/configure", {
      planVersionId: "70a00000-0000-4000-8000-000000000001",
      seatQuantity: 1,
      expectedVersion: 2,
    }).expect(409);
  });
  it("authenticates raw webhooks, durably dedupes and defers missing provider evidence", async () => {
    const payment = await bill(),
      event = {
        id: ref("evt"),
        type: "transaction.completed",
        resourceId: payment.id,
        occurredAt: new Date().toISOString(),
        digest: "a".repeat(64),
      };
    await request(app).post("/api/webhooks/paddle/sandbox").send(event).expect(401);
    for (let i = 0; i < 2; i++)
      await request(app)
        .post("/api/webhooks/paddle/sandbox")
        .set("Paddle-Signature", "test-fixture")
        .send(event)
        .expect(200);
    await runSandboxCycle({ database: payments, adapter });
    expect(
      (
        await owner.query("select count(*)::int n from sandbox_billing_events where event_id=$1", [
          event.id,
        ])
      ).rows[0].n,
    ).toBe(1);
    expect(
      (await owner.query("select state from sandbox_billing_events where event_id=$1", [event.id]))
        .rows[0].state,
    ).toBe("done");
    expect(
      (
        await owner.query(
          "select count(*)::int n from sandbox_billing_transactions where provider_id=$1",
          [payment.id],
        )
      ).rows[0].n,
    ).toBe(1);
  });
  it("retires queued legacy increases without calling even a permissive provider adapter", async () => {
    await bill();
    await legacyIncrease(3, 2000, "queued");
    await Promise.all([
      runSandboxCycle({ database: payments, adapter }),
      runSandboxCycle({ database: payments, adapter }),
    ]);
    expect(executed).toBe(1);
    expect((await get("/billing")).body.agreement.seats).toBe(2);
    expect((await get("/billing")).body.operations[0]).toMatchObject({
      state: "failed",
      reasonCode: "IMMEDIATE_SEAT_INCREASE_DISABLED",
    });
    expect(
      Number(
        (
          await owner.query(
            "select count(*) n from audit_events where organisation_id=$1 and action='billing.increase_disabled'",
            [org],
          )
        ).rows[0].n,
      ),
    ).toBe(1);
  });

  it("reconciles historically accepted funded increases without initiating new charges", async () => {
    const p = await bill();
    const op = await legacyIncrease();
    await runSandboxCycle({ database: payments, adapter });
    expect((await get("/billing")).body.agreement.seats).toBe(2);
    const increase = {
      ...p,
      id: ref("txn"),
      operationId: op,
      seats: 3,
      subtotal: 1000,
      tax: 100,
      total: 1100,
    };
    transactionMap.set(increase.id, increase);
    await reconcileSandbox({ database: payments, adapter });
    expect((await get("/billing")).body.agreement.seats).toBe(3);
  });
  it("schedules decrease without mid-period capacity loss, applies only on verified renewal", async () => {
    const p = await bill();
    // Increase fixture to funded capacity 3 first, then request 2 next renewal.
    const increaseOp = await legacyIncrease();
    await runSandboxCycle({ database: payments, adapter });
    const inc = {
      ...p,
      id: ref("txn"),
      operationId: increaseOp,
      seats: 3,
      subtotal: 1000,
      tax: 100,
      total: 1100,
    };
    transactionMap.set(inc.id, inc);
    await reconcileSandbox({ database: payments, adapter });
    await post("/billing/seats", {
      seats: 2,
      expectedVersion: (await get("/billing")).body.version,
      requestId: crypto.randomUUID(),
    }).expect(200);
    await runSandboxCycle({ database: payments, adapter });
    expect((await get("/billing")).body.agreement).toMatchObject({
      seats: 3,
      pendingSeats: 2,
      changeAt: p.periodEnd,
    });
    const past = new Date(Date.now() - 60000).toISOString(),
      start = new Date(Date.now() - 30 * 86400000).toISOString();
    await owner.query(
      "update sandbox_billing_accounts set paid_until=$1,change_at=$1 where organisation_id=$2",
      [past, org],
    );
    transactionMap.set(p.id, { ...p, periodStart: start, periodEnd: past });
    transactionMap.set(inc.id, { ...inc, periodStart: start, periodEnd: past });
    const renewal = {
      ...p,
      id: ref("txn"),
      operationId: increaseOp,
      periodStart: past,
      periodEnd: new Date(Date.now() + 30 * 86400000).toISOString(),
    };
    transactionMap.set(renewal.id, renewal);
    await reconcileSandbox({ database: payments, adapter });
    expect((await get("/billing")).body.agreement).toMatchObject({
      seats: 2,
      pendingSeats: null,
      changeAt: null,
      status: "active",
    });
    expect(
      (
        await owner.query("select transaction_id from sandbox_billing_operations where id=$1", [
          increaseOp,
        ])
      ).rows[0].transaction_id,
    ).toBe(inc.id);
  });
  it("period-end cancellation preserves paid coverage and cannot be undone by old success", async () => {
    const p = await bill();
    await post("/billing/cancel", {
      expectedVersion: (await get("/billing")).body.version,
      requestId: crypto.randomUUID(),
    }).expect(200);
    await runSandboxCycle({ database: payments, adapter });
    expect((await get("/billing")).body.agreement.status).toBe("active");
    agreementMap.set(p.subscriptionId, {
      id: p.subscriptionId,
      status: "canceled",
      updatedAt: new Date(Date.now() + 1000).toISOString(),
      cancelAt: null,
    });
    await reconcileSandbox({ database: payments, adapter });
    expect((await get("/billing")).body.agreement.status).toBe("cancelled");
    await payments.pool.query("select public.faip_sandbox_apply($1::jsonb)", [JSON.stringify(p)]);
    expect((await get("/billing")).body.agreement.status).toBe("cancelled");
  });
  it("revokes access for full and partial current-period refunds without erasing collections", async () => {
    const p = await bill();
    transactionMap.set(p.id, { ...p, refunded: 100 });
    await reconcileSandbox({ database: payments, adapter });
    expect((await get("/billing")).body.agreement.status).toBe("suspended");
    transactionMap.set(p.id, { ...p, refunded: p.total });
    await reconcileSandbox({ database: payments, adapter });
    expect(
      (
        await owner.query(
          "select refunded from sandbox_billing_transactions where provider_id=$1",
          [p.id],
        )
      ).rows[0].refunded,
    ).toBe(String(p.total));
    expect(
      (await get("/entitlements")).body.decisions.find(
        (d: { feature: string }) => d.feature === "assessments.write",
      ).allowed,
    ).toBe(false);
  });
  it("denies cross tenant billing reads and mutations despite fresh MFA", async () => {
    await checkout().expect(200);
    org = orgB;
    await get("/billing").expect(404);
    await checkout().expect(404);
    await post("/billing/seats", {
      seats: 3,
      maximumChargeMinor: 2000000000,
      expectedVersion: 0,
      requestId: crypto.randomUUID(),
    }).expect(404);
  });
  it("denies unfunded access immediately, offers recovery within seven days and restores only verified coverage", async () => {
    const p = await bill(),
      past = new Date(Date.now() - 86400000).toISOString();
    await owner.query(
      "update sandbox_billing_accounts set paid_until=$1 where organisation_id=$2",
      [past, org],
    );
    transactionMap.set(p.id, {
      ...p,
      periodStart: new Date(Date.now() - 31 * 86400000).toISOString(),
      periodEnd: past,
    });
    expect(
      (await get("/entitlements")).body.decisions.find(
        (d: { feature: string }) => d.feature === "assessments.write",
      ).allowed,
    ).toBe(false);
    await reconcileSandbox({ database: payments, adapter });
    let state = (await get("/billing")).body;
    expect(state.agreement.status).toBe("past_due");
    expect(Date.parse(state.agreement.recoveryUntil) - Date.parse(past)).toBe(7 * 86400000);
    await post("/billing/recovery", {
      expectedVersion: state.version,
      requestId: crypto.randomUUID(),
    }).expect(200);
    expect(
      (await get("/entitlements")).body.decisions.find(
        (d: { feature: string }) => d.feature === "assessments.write",
      ).allowed,
    ).toBe(false);
    const renewal = {
      ...p,
      id: ref("txn"),
      operationId: null,
      periodStart: past,
      periodEnd: new Date(Date.now() + 29 * 86400000).toISOString(),
    };
    transactionMap.set(renewal.id, renewal);
    await reconcileSandbox({ database: payments, adapter });
    state = (await get("/billing")).body;
    expect(state.agreement.status).toBe("active");
    expect(
      (await get("/entitlements")).body.decisions.find(
        (d: { feature: string }) => d.feature === "assessments.write",
      ).allowed,
    ).toBe(true);
  });
  it("expires recovery after seven days and does not resurrect a stale agreement from late funds", async () => {
    const p = await bill(),
      past = new Date(Date.now() - 8 * 86400000).toISOString();
    await owner.query(
      "update sandbox_billing_accounts set paid_until=$1 where organisation_id=$2",
      [past, org],
    );
    transactionMap.set(p.id, {
      ...p,
      periodStart: new Date(Date.now() - 38 * 86400000).toISOString(),
      periodEnd: past,
    });
    await reconcileSandbox({ database: payments, adapter });
    expect((await get("/billing")).body.agreement.status).toBe("expired");
    const late = { ...p, id: ref("txn"), operationId: null, periodStart: past };
    transactionMap.set(late.id, late);
    await reconcileSandbox({ database: payments, adapter });
    expect((await get("/billing")).body.agreement.status).toBe("expired");
    await post("/billing/recovery", {
      expectedVersion: (await get("/billing")).body.version,
      requestId: crypto.randomUUID(),
    }).expect(409);
  });
  it("extends coverage exactly once for a verified renewal and quarantines conflicting event identities", async () => {
    const p = await bill();
    const next = {
      ...p,
      id: ref("txn"),
      operationId: null,
      periodStart: p.periodEnd,
      periodEnd: new Date(Date.now() + 60 * 86400000).toISOString(),
    };
    // A future period cannot be granted early, even with provider-looking evidence.
    transactionMap.set(next.id, next);
    await reconcileSandbox({ database: payments, adapter });
    expect((await get("/billing")).body.agreement.paidUntil).toBe(p.periodEnd);
    const event = {
      id: ref("evt"),
      type: "transaction.completed",
      resourceId: p.id,
      occurredAt: new Date().toISOString(),
      digest: "b".repeat(64),
    };
    await request(app)
      .post("/api/webhooks/paddle/sandbox")
      .set("Paddle-Signature", "test-fixture")
      .send(event)
      .expect(200);
    await request(app)
      .post("/api/webhooks/paddle/sandbox")
      .set("Paddle-Signature", "test-fixture")
      .send({ ...event, digest: "c".repeat(64) })
      .expect(200);
    expect(
      (await owner.query("select state from sandbox_billing_events where event_id=$1", [event.id]))
        .rows[0].state,
    ).toBe("quarantined");
  });
  it("keeps billing entitlements off when the activation flag is disabled", async () => {
    await bill();
    const { subscriptionService } = await import("../modules/subscriptions/service.js");
    const result = await subscriptionService(runtime).entitlements(currentIdentity, org);
    expect(result.decisions.find((d) => d.feature === "assessments.write")?.allowed).toBe(false);
  });
  it("rejects immediate increases regardless of supplied ceiling and keeps MFA and tenant checks", async () => {
    await bill();
    const version = (await get("/billing")).body.version;
    for (const maximumChargeMinor of [undefined, 0, 1100, 2000000000]) {
      const response = await post("/billing/seats", {
        seats: 3,
        maximumChargeMinor,
        expectedVersion: version,
        requestId: crypto.randomUUID(),
      }).expect(409);
      expect(response.body.error.code).toBe("IMMEDIATE_SEAT_INCREASE_DISABLED");
    }
    await post("/billing/preview", { seats: 3, expectedVersion: version }).expect(409);
    expect(
      Number(
        (
          await owner.query(
            "select count(*) n from sandbox_billing_operations where organisation_id=$1 and kind='increase'",
            [org],
          )
        ).rows[0].n,
      ),
    ).toBe(0);
    currentIdentity.mfaVerifiedAt = new Date(Date.now() - 6 * 60000).toISOString();
    await post("/billing/preview", { seats: 3, expectedVersion: version }).expect(403);
    await post("/billing/seats", {
      seats: 3,
      maximumChargeMinor: 1100,
      expectedVersion: version,
      requestId: crypto.randomUUID(),
    }).expect(403);
  });

  it("keeps a failed checkout unfunded and records provider-confirmed cancellation", async () => {
    const op = (await checkout().expect(200)).body.operationId;
    await runSandboxCycle({ database: payments, adapter });
    const id = (
      await owner.query("select transaction_id from sandbox_billing_operations where id=$1", [op])
    ).rows[0].transaction_id;
    const failed: VerifiedPayment = {
      id,
      subscriptionId: ref("sub"),
      customerId: ref("ctm"),
      operationId: op,
      status: "past_due",
      currency: "USD",
      seats: 2,
      interval: "month",
      subtotal: 4000,
      tax: 0,
      total: 4000,
      refunded: 0,
      periodStart: null,
      periodEnd: null,
    };
    transactionMap.set(id, failed);
    await reconcileSandbox({ database: payments, adapter });
    expect((await get("/billing")).body.agreement.status).toBe("pending_activation");
    expect(
      (await get("/entitlements")).body.decisions.find(
        (d: { feature: string }) => d.feature === "assessments.write",
      ).allowed,
    ).toBe(false);
    transactionMap.set(id, { ...failed, status: "canceled" });
    await reconcileSandbox({ database: payments, adapter });
    expect((await get("/billing")).body.agreement.status).toBe("cancelled");
    expect((await get("/billing")).body.operations[0].state).toBe("failed");
  });
  it("recovers a created checkout reference after an ambiguous response without creating a second charge", async () => {
    const op = (await checkout().expect(200)).body.operationId;
    failCommand = true;
    await runSandboxCycle({ database: payments, adapter });
    const id = ref("txn");
    transactionMap.set(id, {
      id,
      operationId: op,
      status: "draft",
      subscriptionId: ref("sub"),
      customerId: ref("ctm"),
      currency: "USD",
      seats: 2,
      interval: "month",
      subtotal: 4000,
      tax: 0,
      total: 4000,
      refunded: 0,
      periodStart: null,
      periodEnd: null,
    });
    await reconcileSandbox({ database: payments, adapter });
    const state = (await get("/billing")).body;
    expect(state.operations[0]).toMatchObject({ state: "accepted", transactionId: id });
    expect(state.agreement.status).toBe("pending_activation");
    expect(executed).toBe(1);
  });
  it("records refunds after cancellation and pause, without reopening access or duplicating observations", async () => {
    for (const status of ["canceled", "paused"]) {
      // Each status gets a separate tenant/account so terminal holds remain irreversible.
      if (status === "paused") {
        org = (
          await owner.query(
            "insert into organisations(name) values('Paused refund tenant') returning id",
          )
        ).rows[0].id;
        await owner.query(
          "insert into organisation_memberships(organisation_id,user_id,role,status,accepted_at) values($1,$2,'owner','active',now())",
          [org, uid],
        );
      }
      const p = await bill();
      agreementMap.set(p.subscriptionId, {
        id: p.subscriptionId,
        status,
        updatedAt: new Date(Date.now() + 1000).toISOString(),
        cancelAt: null,
      });
      transactionMap.set(p.id, { ...p, refunded: 100 });
      await reconcileSandbox({ database: payments, adapter });
      transactionMap.set(p.id, { ...p, refunded: p.total });
      await reconcileSandbox({ database: payments, adapter });
      const count = async () =>
        Number(
          (
            await owner.query(
              "select count(*) n from audit_events where organisation_id=$1 and action='billing.payment_observed'",
              [org],
            )
          ).rows[0].n,
        );
      const observations = await count();
      await reconcileSandbox({ database: payments, adapter });
      // Even a stale verified snapshot cannot reduce refund evidence or create duplicate audit facts.
      transactionMap.set(p.id, { ...p, refunded: 100 });
      await reconcileSandbox({ database: payments, adapter });
      expect(await count()).toBe(observations);
      expect(
        (
          await owner.query(
            "select refunded from sandbox_billing_transactions where provider_id=$1",
            [p.id],
          )
        ).rows[0].refunded,
      ).toBe(String(p.total));
      expect((await get("/billing")).body.agreement.status).toBe(
        status === "canceled" ? "cancelled" : "suspended",
      );
      expect(
        (await get("/entitlements")).body.decisions.find(
          (d: { feature: string }) => d.feature === "assessments.write",
        ).allowed,
      ).toBe(false);
    }
  });
  it("records a historical full refund without revoking the separately funded current period", async () => {
    const p = await bill(),
      past = new Date(Date.now() - 1000).toISOString();
    // Prior paid coverage is historical; current coverage is a separate verified renewal.
    await owner.query(
      "update sandbox_billing_accounts set paid_until=$1 where organisation_id=$2",
      [past, org],
    );
    transactionMap.set(p.id, {
      ...p,
      periodStart: new Date(Date.now() - 31 * 86400000).toISOString(),
      periodEnd: past,
    });
    const renewal = { ...p, id: ref("txn"), operationId: null, periodStart: past };
    transactionMap.set(renewal.id, renewal);
    await reconcileSandbox({ database: payments, adapter });
    transactionMap.set(p.id, {
      ...p,
      periodStart: new Date(Date.now() - 31 * 86400000).toISOString(),
      periodEnd: past,
      refunded: p.total,
    });
    await reconcileSandbox({ database: payments, adapter });
    await reconcileSandbox({ database: payments, adapter });
    expect((await get("/billing")).body.agreement.status).toBe("active");
    expect(
      (await get("/entitlements")).body.decisions.find(
        (d: { feature: string }) => d.feature === "assessments.write",
      ).allowed,
    ).toBe(true);
    expect(
      (
        await owner.query(
          "select refunded from sandbox_billing_transactions where provider_id=$1",
          [p.id],
        )
      ).rows[0].refunded,
    ).toBe(String(p.total));
  });
  it("retains financial evidence but never grants an increase exceeding the stored consent limit", async () => {
    const p = await bill();
    const op = await legacyIncrease(3, 1000);
    await runSandboxCycle({ database: payments, adapter });
    const increase = {
      ...p,
      id: ref("txn"),
      operationId: op,
      seats: 3,
      subtotal: 1000,
      tax: 100,
      total: 1100,
    };
    transactionMap.set(increase.id, increase);
    await Promise.all([
      reconcileSandbox({ database: payments, adapter }),
      reconcileSandbox({ database: payments, adapter }),
    ]);
    await reconcileSandbox({ database: payments, adapter });
    expect((await get("/billing")).body.agreement.seats).toBe(2);
    expect(
      (
        await owner.query("select total from sandbox_billing_transactions where provider_id=$1", [
          increase.id,
        ])
      ).rows[0].total,
    ).toBe("1100");
    expect(
      (
        await owner.query("select state,reason_code from sandbox_billing_operations where id=$1", [
          op,
        ])
      ).rows[0],
    ).toMatchObject({ state: "unknown", reason_code: "PRORATION_LIMIT_EXCEEDED" });
    expect(
      Number(
        (
          await owner.query(
            "select count(*) n from audit_events where organisation_id=$1 and action='billing.proration_limit_exceeded'",
            [org],
          )
        ).rows[0].n,
      ),
    ).toBe(1);
  });

  it("denies direct runtime increase requests and protects the worker retirement function", async () => {
    await bill();
    const version = (await get("/billing")).body.version;
    await expect(
      withOrganisation(
        runtime,
        currentIdentity,
        org,
        (db) =>
          db.execute(
            sql`select public.faip_sandbox_request(${org}::uuid,'increase','month',3,${version},${crypto.randomUUID()}::uuid,1100)`,
          ),
        true,
      ),
    ).rejects.toMatchObject({
      cause: { code: "P0003", message: "Immediate seat increases disabled" },
    });
    await rejectsCode(
      runtime.pool.query("select public.faip_sandbox_block_increase($1,$2)", [
        crypto.randomUUID(),
        crypto.randomUUID(),
      ]),
      "42501",
    );
    await owner.query(
      "update auth_mfa_sessions set verified_at=now()-interval '6 minutes' where session_id=$1",
      [session],
    );
    await expect(
      withOrganisation(
        runtime,
        currentIdentity,
        org,
        (db) =>
          db.execute(
            sql`select public.faip_sandbox_request(${org}::uuid,'increase','month',3,${version},${crypto.randomUUID()}::uuid,1100)`,
          ),
        true,
      ),
    ).rejects.toMatchObject({ cause: { code: "42501" } });
    const legacy = await legacyIncrease(3, 1000, "queued");
    await rejectsCode(
      payments.pool.query("select public.faip_sandbox_block_increase($1,$2)", [
        legacy,
        crypto.randomUUID(),
      ]),
      "P0001",
    );
    await rejectsCode(
      payments.pool.query("select public.faip_sandbox_block_increase($1,NULL)", [legacy]),
      "P0001",
    );
    const before = executed;
    await runSandboxCycle({ database: payments, adapter });
    expect(executed).toBe(before);
  });

  it("records an initial collection for a canceled provider agreement without activating it", async () => {
    const op = (await checkout().expect(200)).body.operationId;
    await runSandboxCycle({ database: payments, adapter });
    const id = (
      await owner.query("select transaction_id from sandbox_billing_operations where id=$1", [op])
    ).rows[0].transaction_id;
    const sub = ref("sub"),
      p: VerifiedPayment = {
        id,
        subscriptionId: sub,
        customerId: ref("ctm"),
        operationId: op,
        status: "completed",
        currency: "USD",
        seats: 2,
        interval: "month",
        subtotal: 4000,
        tax: 0,
        total: 4000,
        refunded: 0,
        periodStart: new Date(Date.now() - 1000).toISOString(),
        periodEnd: new Date(Date.now() + 86400000).toISOString(),
      };
    transactionMap.set(id, p);
    agreementMap.set(sub, {
      id: sub,
      status: "canceled",
      updatedAt: new Date().toISOString(),
      cancelAt: null,
    });
    await reconcileSandbox({ database: payments, adapter });
    expect((await get("/billing")).body.agreement.status).toBe("pending_activation");
    expect(
      Number(
        (
          await owner.query(
            "select count(*) n from sandbox_billing_transactions where provider_id=$1",
            [id],
          )
        ).rows[0].n,
      ),
    ).toBe(1);
    expect(
      (await get("/entitlements")).body.decisions.find(
        (d: { feature: string }) => d.feature === "assessments.write",
      ).allowed,
    ).toBe(false);
  });

  it("keeps already accepted legacy increases pending review and never resubmits them", async () => {
    await bill();
    const op = await legacyIncrease();
    await runSandboxCycle({ database: payments, adapter });
    await reconcileSandbox({ database: payments, adapter });
    expect(executed).toBe(1);
    expect(
      (await owner.query("select state from sandbox_billing_operations where id=$1", [op])).rows[0]
        .state,
    ).toBe("accepted");
    await post("/billing/cancel", {
      expectedVersion: (await get("/billing")).body.version,
      requestId: crypto.randomUUID(),
    }).expect(409);
    expect((await get("/billing")).body.agreement.seats).toBe(2);
  });
});

describe("persistent engineering projects and pipeline assets", () => {
  const origin = "http://localhost:5173";
  let engineeringDatabase: Database;
  let org: string, foreignOrg: string, engineerId: string, viewerId: string, adminId: string;
  const actorLookups: string[][] = [];
  let resolveEngineeringActorDisplayNames: (
    userIds: readonly string[],
  ) => Promise<ReadonlyMap<string, string>>;
  const projectInput = {
    name: "Subsea development",
    description: "Engineering basis",
    status: "draft",
  };
  const assetInput = (projectId: string) => ({
    projectId,
    identifier: "FL-" + randomBytes(5).toString("hex").toUpperCase(),
    name: "Production flowline",
    description: "Design record",
    assetType: "flowline",
    status: "draft",
    material: "API 5L X65",
    insulation: "Wet insulation",
    specifications: {
      lengthM: 12500,
      outerDiameterMm: 323.9,
      wallThicknessMm: 20,
      designPressureBarg: 250,
      designTemperatureC: 120,
      waterDepthM: 1450,
    },
  });
  const appFor = (userId: string) =>
    createApp({
      env: validateServerEnv({
        NODE_ENV: "test",
        DATABASE_URL: runtimeUrl,
        FRONTEND_ORIGIN: origin,
        LOG_LEVEL: "silent",
      }),
      database: engineeringDatabase,
      authentication: { resolveIdentity: async () => identity(userId) },
      engineeringActorDisplayNames: resolveEngineeringActorDisplayNames,
    });
  const send = (
    method: "post" | "patch" | "delete",
    path: string,
    body: object,
    user = userA,
    tenant = org,
  ) => {
    const client = request(appFor(user));
    return client[method]("/api/v1/organisations/" + tenant + path)
      .set("Origin", origin)
      .send(body);
  };
  const read = (path: string, user = userA, tenant = org) =>
    request(appFor(user)).get("/api/v1/organisations/" + tenant + path);
  const createProject = async () =>
    (await send("post", "/projects", projectInput).expect(201)).body;
  beforeAll(async () => {
    engineeringDatabase = createDatabase(runtimeUrl, 4);
    const people = await owner.query(
      "INSERT INTO users(email,display_name,email_verified_at) VALUES('engineering@faip.example','Engineer',now()),('engineering-viewer@faip.example','Viewer',now()),('engineering-admin@faip.example','Admin',now()) RETURNING id",
    );
    [engineerId, viewerId, adminId] = people.rows.map((row) => row.id);
    const organisations = await owner.query(
      "INSERT INTO organisations(name) VALUES('Engineering test'),('Engineering foreign') RETURNING id",
    );
    [org, foreignOrg] = organisations.rows.map((row) => row.id);
    await owner.query(
      "INSERT INTO organisation_memberships(organisation_id,user_id,role,status,accepted_at) VALUES($1,$3,'owner','active',now()),($1,$4,'engineer','active',now()),($1,$5,'viewer','active',now()),($1,$6,'admin','active',now()),($2,$7,'owner','active',now())",
      [org, foreignOrg, userA, engineerId, viewerId, adminId, userB],
    );
    const identityIntegration = createAuthentication(
      validateServerEnv({
        NODE_ENV: "test",
        DATABASE_URL: runtimeUrl,
        AUTH_PROVIDER: "better-auth",
        AUTH_DATABASE_URL: identityUrl,
        AUTH_BASE_URL: origin,
        FRONTEND_ORIGIN: origin,
        BETTER_AUTH_SECRET: randomBytes(48).toString("hex"),
        LOG_LEVEL: "silent",
      }),
      identityDatabase,
      { async send() {} },
      createLogger("silent"),
    );
    resolveEngineeringActorDisplayNames = async (userIds) => {
      actorLookups.push([...userIds]);
      return identityIntegration.resolveDisplayNames(userIds);
    };
  });
  afterAll(async () => {
    await engineeringDatabase?.close();
  });
  it("returns tenant-scoped counts and the latest four of multi-page records", async () => {
    const prefix = "SUMMARY-" + randomBytes(5).toString("hex").toUpperCase();
    const [projectBaseline, assetBaseline] = await Promise.all([
      owner.query(
        "select count(*)::int as count from engineering_projects where organisation_id=$1 and deleted_at is null",
        [org],
      ),
      owner.query(
        "select count(*)::int as count from pipeline_assets where organisation_id=$1 and deleted_at is null",
        [org],
      ),
    ]);
    await owner.query("BEGIN");
    try {
      await owner.query(
        "select set_config('app.user_id',$1,true),set_config('app.organisation_id',$2,true)",
        [userA, org],
      );
      await owner.query(
        `insert into engineering_projects(organisation_id,created_by_user_id,updated_by_user_id,name,description,status)
         select $1,$2,$2,$3||'-'||n,'Dashboard summary test','draft' from generate_series(1,105) n`,
        [org, userA, prefix],
      );
      await owner.query(
        `insert into pipeline_assets(organisation_id,created_by_user_id,updated_by_user_id,project_id,identifier,name,description,asset_type,status,material,insulation,length_m,outer_diameter_mm,wall_thickness_mm,design_pressure_barg,design_temperature_c,water_depth_m)
         select $1,$2,$2,p.id,$3||'-'||upper(replace(p.id::text,'-','')),p.name,'Dashboard summary test','flowline','draft','API 5L X65','',1000,323.9,20,100,50,500
         from engineering_projects p where p.organisation_id=$1 and p.name like $3||'-%'`,
        [org, userA, prefix],
      );
      await owner.query("COMMIT");
    } catch (error) {
      await owner.query("ROLLBACK");
      throw error;
    }
    const summary = (await read("/engineering-summary").expect(200)).body;
    expect(summary.projects.count).toBe(projectBaseline.rows[0].count + 105);
    expect(summary.assets.count).toBe(assetBaseline.rows[0].count + 105);
    expect(summary.projects.recent).toHaveLength(4);
    expect(summary.assets.recent).toHaveLength(4);
    const expectedProjectIds = await owner.query(
      "select id from engineering_projects where organisation_id=$1 and name like $2||'-%' order by updated_at desc,id desc limit 4",
      [org, prefix],
    );
    const expectedAssetIds = await owner.query(
      "select id from pipeline_assets where organisation_id=$1 and name like $2||'-%' order by updated_at desc,id desc limit 4",
      [org, prefix],
    );
    expect(summary.projects.recent.map((item: { id: string }) => item.id)).toEqual(
      expectedProjectIds.rows.map((row) => row.id),
    );
    expect(summary.assets.recent.map((item: { id: string }) => item.id)).toEqual(
      expectedAssetIds.rows.map((row) => row.id),
    );
    await read("/engineering-summary", viewerId).expect(200);
    await read("/engineering-summary", userB).expect(404);
    const foreign = (await read("/engineering-summary", userB, foreignOrg).expect(200)).body;
    const foreignCount = await owner.query(
      "select count(*)::int as count from engineering_projects where organisation_id=$1 and deleted_at is null",
      [foreignOrg],
    );
    expect(foreign.projects.count).toBe(foreignCount.rows[0].count);
    expect(
      foreign.projects.recent.some((item: { id: string }) =>
        summary.projects.recent.some((owned: { id: string }) => owned.id === item.id),
      ),
    ).toBe(false);
  });
  it("persists projects and assets with explicit units, server metadata and exact first snapshots", async () => {
    const project = await createProject();
    const input = assetInput(project.id);
    const created = (await send("post", "/assets", input, engineerId).expect(201)).body;
    expect(created).toMatchObject({
      ...input,
      organisationId: org,
      version: 1,
      createdByUserId: engineerId,
      updatedByUserId: engineerId,
      deletedAt: null,
    });
    expect((await read("/assets/" + created.id).expect(200)).body).toEqual(created);
    expect((await read("/projects/" + project.id).expect(200)).body).toMatchObject({
      ...project,
      createdByDisplayName: "A",
      updatedByDisplayName: "A",
    });
    const history = (await read("/assets/" + created.id + "/revisions").expect(200)).body;
    expect(history.items).toHaveLength(1);
    expect(history.items[0]).toMatchObject({
      action: "created",
      version: 1,
      changedByUserId: engineerId,
      snapshot: created,
    });
    const audit = await owner.query("select action from audit_events where target_id=$1", [
      created.id,
    ]);
    expect(audit.rows).toEqual([{ action: "engineering.asset.created" }]);
  });
  it("resolves project actors only from the active workspace and keeps actor IDs immutable", async () => {
    actorLookups.length = 0;
    const project = await createProject();
    const updated = (
      await send(
        "patch",
        "/projects/" + project.id,
        {
          name: "Subsea development updated",
          description: "Engineering basis",
          status: "active",
          expectedVersion: 1,
        },
        engineerId,
      ).expect(200)
    ).body;
    const details = (await read("/projects/" + project.id).expect(200)).body;
    expect(details).toMatchObject({
      createdByUserId: userA,
      createdByDisplayName: "A",
      updatedByUserId: engineerId,
      updatedByDisplayName: "Engineer",
    });
    expect(updated.updatedByUserId).toBe(engineerId);

    const snapshot = (
      await owner.query(
        "SELECT snapshot FROM engineering_project_revisions WHERE organisation_id=$1 AND record_id=$2 ORDER BY version DESC LIMIT 1",
        [org, project.id],
      )
    ).rows[0].snapshot;
    await owner.query(
      "INSERT INTO engineering_project_revisions(organisation_id,record_id,version,action,snapshot,changed_by_user_id) VALUES($1,$2,3,'updated',$3::jsonb,$4)",
      [org, project.id, JSON.stringify(snapshot), userB],
    );
    await owner.query("UPDATE users SET status='suspended' WHERE id=$1", [adminId]);
    try {
      await owner.query(
        "INSERT INTO engineering_project_revisions(organisation_id,record_id,version,action,snapshot,changed_by_user_id) VALUES($1,$2,4,'updated',$3::jsonb,$4)",
        [org, project.id, JSON.stringify(snapshot), adminId],
      );
      actorLookups.length = 0;
      const revisions = (await read("/projects/" + project.id + "/revisions").expect(200)).body;
      expect(revisions.items[0]).toMatchObject({
        changedByUserId: adminId,
        changedByDisplayName: "Workspace member",
      });
      expect(revisions.items[1]).toMatchObject({
        changedByUserId: userB,
        changedByDisplayName: "Former workspace member",
      });
      expect(revisions.items[2]).toMatchObject({
        changedByUserId: engineerId,
        changedByDisplayName: "Engineer",
      });
      expect(actorLookups.flat()).not.toContain(userB);
    } finally {
      await owner.query("UPDATE users SET status='active' WHERE id=$1", [adminId]);
    }
  });
  it("allows readers but denies viewer writes and engineer deletion; administrator can delete", async () => {
    const project = await createProject();
    const asset = (await send("post", "/assets", assetInput(project.id)).expect(201)).body;
    await read("/projects/" + project.id, viewerId).expect(200);
    await read("/assets/" + asset.id, viewerId).expect(200);
    await send("post", "/projects", projectInput, viewerId).expect(403);
    await send("post", "/assets", assetInput(project.id), viewerId).expect(403);
    await send(
      "patch",
      "/projects/" + project.id,
      { ...projectInput, expectedVersion: 1 },
      viewerId,
    ).expect(403);
    await send(
      "patch",
      "/assets/" + asset.id,
      { ...assetInput(project.id), expectedVersion: 1 },
      viewerId,
    ).expect(403);
    await send("delete", "/projects/" + project.id, { expectedVersion: 1 }, engineerId).expect(403);
    await send("post", "/projects", projectInput, engineerId).expect(201);
    await send("delete", "/assets/" + asset.id, { expectedVersion: 1 }, adminId).expect(204);
    await send("delete", "/projects/" + project.id, { expectedVersion: 1 }, adminId).expect(204);
  });
  it("validates names, enums, units, finite geometry and rejects forged creation metadata", async () => {
    await send("post", "/projects", { ...projectInput, name: " " }).expect(422);
    await send("post", "/projects", { ...projectInput, status: "live" }).expect(422);
    await send("post", "/projects", { ...projectInput, createdByUserId: userB }).expect(422);
    const project = await createProject(),
      input = assetInput(project.id);
    for (const invalid of [
      { ...input, specifications: { ...input.specifications, lengthM: 0 } },
      { ...input, specifications: { ...input.specifications, waterDepthM: -1 } },
      { ...input, specifications: { ...input.specifications, wallThicknessMm: 200 } },
      { ...input, specifications: { ...input.specifications, designTemperatureC: -274 } },
      { ...input, specifications: { ...input.specifications, outerDiameterMm: "323.9" } },
      { ...input, specifications: { ...input.specifications, pressurePsi: 250 } },
      { ...input, identifier: "<bad>" },
    ])
      await send("post", "/assets", invalid).expect(422);
    const count = await owner.query(
      "select count(*)::int as n from pipeline_assets where project_id=$1",
      [project.id],
    );
    expect(count.rows[0].n).toBe(0);
  });
  it("denies foreign tenant reads, lists, revisions, updates and cross-tenant project attachment", async () => {
    const project = await createProject();
    const asset = (await send("post", "/assets", assetInput(project.id)).expect(201)).body;
    for (const path of [
      "/projects",
      "/projects/" + project.id,
      "/projects/" + project.id + "/revisions",
      "/assets/" + asset.id,
    ])
      await read(path, userB).expect(404);
    await send(
      "patch",
      "/projects/" + project.id,
      { ...projectInput, expectedVersion: 1 },
      userB,
    ).expect(404);
    const foreignProject = (
      await send("post", "/projects", projectInput, userB, foreignOrg).expect(201)
    ).body;
    await send("post", "/assets", assetInput(foreignProject.id)).expect(404);
    await read("/projects/" + foreignProject.id).expect(404);
    const foreignAsset = (
      await send("post", "/assets", assetInput(foreignProject.id), userB, foreignOrg).expect(201)
    ).body;
    await read("/assets/" + foreignAsset.id).expect(404);
    expect((await read("/assets?projectId=" + foreignProject.id).expect(200)).body.items).toEqual(
      [],
    );
    expect(
      (await read("/assets?projectId=" + project.id, userB, foreignOrg).expect(200)).body.items,
    ).toEqual([]);
    await read("/projects/not-a-uuid").expect(422);
    await read("/projects/00000000-0000-4000-8000-000000000001").expect(404);
    await rawContext(userB, foreignOrg, async (db) => {
      expect(
        (await db.query("select id from engineering_projects where id=$1", [project.id])).rowCount,
      ).toBe(0);
      expect(
        (await db.query("select id from pipeline_asset_revisions where record_id=$1", [asset.id]))
          .rowCount,
      ).toBe(0);
    });
  });
  it("normalizes asset identifiers and enforces organisation-wide uniqueness", async () => {
    const project = await createProject(),
      other = await createProject(),
      input = assetInput(project.id);
    const asset = (
      await send("post", "/assets", { ...input, identifier: " line-unique " }).expect(201)
    ).body;
    expect(asset.identifier).toBe("LINE-UNIQUE");
    await send("post", "/assets", {
      ...input,
      projectId: other.id,
      identifier: "line-unique",
    }).expect(409);
    const foreignProject = (
      await send("post", "/projects", projectInput, userB, foreignOrg).expect(201)
    ).body;
    await send(
      "post",
      "/assets",
      { ...input, projectId: foreignProject.id, identifier: "line-unique" },
      userB,
      foreignOrg,
    ).expect(201);
  });
  it("serializes simultaneous edits and retains only the winning revision and audit event", async () => {
    const project = await createProject();
    const results = await Promise.all(
      ["First edit", "Second edit"].map((name) =>
        send(
          "patch",
          "/projects/" + project.id,
          { ...projectInput, name, expectedVersion: 1 },
          engineerId,
        ),
      ),
    );
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    const history = (await read("/projects/" + project.id + "/revisions").expect(200)).body.items;
    expect(history.map((r: { version: number }) => r.version).sort()).toEqual([1, 2]);
    const audit = await owner.query(
      "select count(*)::int as n from audit_events where target_id=$1 and action='engineering.project.updated'",
      [project.id],
    );
    expect(audit.rows[0].n).toBe(1);
    const current = (await read("/projects/" + project.id).expect(200)).body;
    expect(current.version).toBe(2);
    expect(current.updatedByUserId).toBe(engineerId);
  });
  it("rejects stale asset edits and deletion while preserving immutable old specifications", async () => {
    const project = await createProject(),
      input = assetInput(project.id);
    const asset = (await send("post", "/assets", input).expect(201)).body;
    await send("patch", "/assets/" + asset.id, {
      ...input,
      specifications: { ...input.specifications, lengthM: 13000 },
      expectedVersion: 1,
    }).expect(200);
    await send("patch", "/assets/" + asset.id, { ...input, expectedVersion: 1 }).expect(409);
    await send("delete", "/assets/" + asset.id, { expectedVersion: 1 }).expect(409);
    const history = (await read("/assets/" + asset.id + "/revisions").expect(200)).body.items;
    expect(
      history.find((r: { version: number }) => r.version === 1).snapshot.specifications.lengthM,
    ).toBe(12500);
    expect(
      history.find((r: { version: number }) => r.version === 2).snapshot.specifications.lengthM,
    ).toBe(13000);
  });
  it("keeps history on deletion and prevents deleting a project with live assets", async () => {
    const project = await createProject(),
      input = assetInput(project.id);
    const asset = (await send("post", "/assets", input).expect(201)).body;
    await send("delete", "/projects/" + project.id, { expectedVersion: 1 }).expect(409);
    await send("delete", "/assets/" + asset.id, { expectedVersion: 1 }).expect(204);
    await read("/assets/" + asset.id).expect(404);
    const history = (await read("/assets/" + asset.id + "/revisions").expect(200)).body.items;
    expect(history.find((r: { version: number }) => r.version === 2)).toMatchObject({
      action: "deleted",
      snapshot: { deletedAt: expect.any(String) },
    });
    await send("delete", "/projects/" + project.id, { expectedVersion: 1 }).expect(204);
    await read("/projects/" + project.id).expect(404);
    await send("post", "/assets", assetInput(project.id)).expect(404);
    const listed = (await read("/projects?limit=100").expect(200)).body.items;
    expect(listed.some((r: { id: string }) => r.id === project.id)).toBe(false);
  });
  it("paginates real records and filters assets by project", async () => {
    const project = await createProject(),
      other = await createProject();
    const first = (await send("post", "/assets", assetInput(project.id)).expect(201)).body;
    await send("post", "/assets", assetInput(other.id)).expect(201);
    const filtered = (await read("/assets?projectId=" + project.id).expect(200)).body.items;
    expect(filtered.map((r: { id: string }) => r.id)).toEqual([first.id]);
    const a = (await read("/projects?limit=1").expect(200)).body;
    const b = (await read("/projects?limit=1&after=" + a.nextCursor).expect(200)).body;
    expect(a.items[0].id).not.toBe(b.items[0].id);
    await read("/projects?limit=101").expect(422);
  });
  it("enforces dimensions and append-only revision history in PostgreSQL", async () => {
    const project = await createProject(),
      input = assetInput(project.id);
    const asset = (await send("post", "/assets", input).expect(201)).body;
    await rejectsCode(
      rawContext(userA, org, (db) =>
        db.query("update pipeline_assets set length_m=-1,version=version+1 where id=$1", [
          asset.id,
        ]),
      ),
      "23514",
    );
    await rejectsCode(
      rawContext(userA, org, (db) =>
        db.query("update engineering_project_revisions set version=9 where record_id=$1", [
          project.id,
        ]),
      ),
      "42501",
    );
    await rejectsCode(
      rawContext(userA, org, (db) =>
        db.query("delete from pipeline_assets where id=$1", [asset.id]),
      ),
      "42501",
    );
    await rejectsCode(
      rawContext(viewerId, org, (db) =>
        db.query(
          "insert into engineering_projects(organisation_id,name,status) values($1,'Forged','draft')",
          [org],
        ),
      ),
      "42501",
    );
    expect((await read("/assets/" + asset.id).expect(200)).body.version).toBe(1);
  });
  it("paginates revisions in chronological order without crossing record boundaries", async () => {
    const project = await createProject();
    for (let version = 1; version <= 3; version++) {
      await send("patch", "/projects/" + project.id, {
        ...projectInput,
        name: "Revision " + (version + 1),
        expectedVersion: version,
      }).expect(200);
    }
    const first = (await read("/projects/" + project.id + "/revisions?limit=2").expect(200)).body;
    const second = (
      await read("/projects/" + project.id + "/revisions?limit=2&after=" + first.nextCursor).expect(
        200,
      )
    ).body;
    expect(first.items.map((r: { version: number }) => r.version)).toEqual([4, 3]);
    expect(second.items.map((r: { version: number }) => r.version)).toEqual([2, 1]);
    expect(second.nextCursor).toBeNull();
    const other = await createProject();
    const wrongCursor = (
      await read("/projects/" + other.id + "/revisions?after=" + first.nextCursor).expect(200)
    ).body;
    expect(wrongCursor.items).toEqual([]);
  });
  it("serializes project deletion with asset creation across database connections", async () => {
    const project = await createProject();
    const [deletion, creation] = await Promise.all([
      send("delete", "/projects/" + project.id, { expectedVersion: 1 }),
      send("post", "/assets", assetInput(project.id)),
    ]);
    expect([
      [204, 404],
      [409, 201],
    ]).toContainEqual([deletion.status, creation.status]);
    const rows = await owner.query(
      "select a.id from pipeline_assets a join engineering_projects p on p.id=a.project_id where p.id=$1 and p.deleted_at is not null and a.deleted_at is null",
      [project.id],
    );
    expect(rows.rowCount).toBe(0);
  });
  it("stores workspace-scoped scenario drafts, enforces the raw contract, and reports blocked readiness", async () => {
    const project = await createProject();
    const asset = (await send("post", "/assets", assetInput(project.id)).expect(201)).body;
    const base = `/assets/${asset.id}/scenarios`;
    const body = {
      name: "Cold restart case",
      description: "Operator-entered draft for engineering review.",
      modelInputs: { T_inlet: 12.5, Q_gas: 8, insulation: 1 },
      inputSources: { T_inlet: "Design basis note rev 3", insulation: "Asset register entry" },
    };
    const payloadCheck = await owner.query(
      "SELECT public.faip_scenario_payload_valid($1::jsonb,$2::jsonb) AS valid",
      [JSON.stringify(body.modelInputs), JSON.stringify(body.inputSources)],
    );
    expect(payloadCheck.rows[0].valid).toBe(true);
    const directInsertFailure = await rawContext(engineerId, org, (client) =>
      client.query(
        "INSERT INTO operating_scenarios(organisation_id,asset_id,name,description,status,model_inputs,input_sources,version,created_by_user_id,updated_by_user_id) VALUES($1,$2,$3,$4,'draft',$5::jsonb,$6::jsonb,1,$7,$7)",
        [
          org,
          asset.id,
          body.name,
          body.description,
          JSON.stringify(body.modelInputs),
          JSON.stringify(body.inputSources),
          engineerId,
        ],
      ),
    ).then(
      () => null,
      (error: { code?: string; constraint?: string }) => ({
        code: error.code,
        constraint: error.constraint,
      }),
    );
    expect(directInsertFailure).toBeNull();
    const createResponse = await send("post", base, body, engineerId);
    expect(createResponse.status, JSON.stringify(createResponse.body)).toBe(201);
    const created = createResponse.body;
    expect(created).toMatchObject({
      organisationId: org,
      assetId: asset.id,
      name: body.name,
      status: "draft",
      version: 1,
      modelInputs: body.modelInputs,
      inputSources: body.inputSources,
      readiness: {
        contractVersion: "legacy-v2.1",
        executionEnabled: false,
        status: "blocked",
        requiredInputCount: 18,
        providedInputCount: 3,
        invalidFields: [],
      },
    });
    expect(created.readiness.missingFields).toHaveLength(15);
    expect(created.readiness.unresolvedUnitOrDefinitionFields).toHaveLength(18);
    expect(created.readiness.unapprovedRangeFields).toHaveLength(18);
    expect(created.readiness.sourceNotesMissing).toContain("Q_gas");
    expect(created.readiness.explanation).toContain("cannot be executed");

    const listed = (await read(base).expect(200)).body;
    expect(listed.items).toHaveLength(1);
    expect(listed.items[0]).toMatchObject({ id: created.id, providedInputCount: 3 });
    const resumed = (await read(`${base}/${created.id}`, engineerId).expect(200)).body;
    expect(resumed.modelInputs).toEqual(body.modelInputs);
    expect(resumed.inputSources).toEqual(body.inputSources);

    const revisions = (await read(`${base}/${created.id}/revisions`).expect(200)).body;
    expect(revisions.items).toHaveLength(1);
    expect(revisions.items[0]).toMatchObject({
      version: 1,
      action: "created",
      changedByUserId: engineerId,
      snapshot: { modelInputs: body.modelInputs, readiness: { executionEnabled: false } },
    });
    const audit = await owner.query(
      "SELECT metadata FROM audit_events WHERE target_id=$1 AND action='engineering.scenario.created'",
      [created.id],
    );
    expect(audit.rows[0].metadata).toEqual({ outcome: "success" });
    expect(JSON.stringify(audit.rows[0].metadata)).not.toContain("Q_gas");

    await send("post", base, { ...body, modelInputs: { insulation: 1.5 } }, engineerId).expect(422);
    await send("post", base, { ...body, modelInputs: { T_inlet: "12.5" } }, engineerId).expect(422);
    await send("post", base, { ...body, modelInputs: { imaginary_input: 10 } }, engineerId).expect(
      422,
    );

    const updatedBody = {
      ...body,
      name: "Cold restart case revised",
      modelInputs: { T_inlet: 12.5, Q_gas: 9, insulation: 2 },
      expectedVersion: 1,
    };
    const updates = await Promise.all([
      send("patch", `${base}/${created.id}`, updatedBody, engineerId),
      send(
        "patch",
        `${base}/${created.id}`,
        { ...updatedBody, name: "Concurrent edit" },
        engineerId,
      ),
    ]);
    expect(updates.map((response) => response.status).sort()).toEqual([200, 409]);
    const saved = (await read(`${base}/${created.id}`).expect(200)).body;
    expect(saved.version).toBe(2);
    expect(saved.readiness.status).toBe("blocked");
    expect(saved.readiness.executionEnabled).toBe(false);
    const savedRevisions = (await read(`${base}/${created.id}/revisions?limit=10`).expect(200))
      .body;
    expect(savedRevisions.items.map((row: { version: number }) => row.version)).toEqual([2, 1]);

    await send("post", base, body, viewerId).expect(403);
    await send(
      "patch",
      `${base}/${created.id}`,
      { ...updatedBody, expectedVersion: 2 },
      viewerId,
    ).expect(403);
    await read(`${base}/${created.id}`, viewerId).expect(200);
    await read(`${base}/${created.id}`, userB, foreignOrg).expect(404);
    await read(`/assets/${asset.id}/scenarios`, userA, foreignOrg).expect(404);
    await read(`/assets/${asset.id}/scenarios/${created.id}`, userA, foreignOrg).expect(404);
    await request(appFor(engineerId))
      .post(`/api/v1/organisations/${org}${base}/${created.id}/execute`)
      .set("Origin", origin)
      .send({})
      .expect(404);
  });

  it("prepares immutable workspace assessments from an exact scenario revision without executing the model", async () => {
    const project = await createProject();
    const asset = (await send("post", "/assets", assetInput(project.id)).expect(201)).body;
    const modelInputs = Object.fromEntries(
      modelInputSpecification.map((field, index) => [
        field.name,
        field.name === "insulation" ? 1 : index + 1,
      ]),
    );
    const inputSources = Object.fromEntries(
      modelInputSpecification.map((field) => [field.name, `Synthetic QA source for ${field.name}`]),
    );
    const scenarioPath = `/assets/${asset.id}/scenarios`;
    const scenario = (
      await send("post", scenarioPath, {
        name: "Prepared QA envelope",
        description: "Synthetic assessment preparation fixture.",
        modelInputs,
        inputSources,
      }).expect(201)
    ).body;
    const preparationPath = `/projects/${project.id}/assets/${asset.id}/scenarios/${scenario.id}/assessments`;
    const requestBody = {
      expectedScenarioRevision: 1,
      idempotencyKey: crypto.randomUUID(),
    };
    const prepared = await send("post", preparationPath, requestBody, engineerId);
    expect(prepared.status, JSON.stringify(prepared.body)).toBe(201);
    expect(prepared.body).toMatchObject({
      created: true,
      assessment: {
        organisationId: org,
        projectId: project.id,
        assetId: asset.id,
        scenarioId: scenario.id,
        sourceScenarioRevision: 1,
        inputSnapshot: modelInputs,
        inputProvenanceSnapshot: inputSources,
        modelVersion: "legacy-v2.1-6dd24a11d145",
        status: "awaiting_scientific_authorization",
        completedAt: null,
        executionMetadata: null,
        modelOutputSnapshot: null,
        failureCode: null,
        failureMessage: null,
      },
    });
    expect(prepared.body.assessment.inputSnapshotSha256).toMatch(/^[a-f0-9]{64}$/);
    expect(prepared.body.assessment.inputSnapshot.insulation).toBe(1);

    const repeated = await send("post", preparationPath, requestBody, engineerId).expect(200);
    expect(repeated.body.created).toBe(false);
    expect(repeated.body.assessment.id).toBe(prepared.body.assessment.id);
    const duplicateWithNewKey = await send(
      "post",
      preparationPath,
      {
        ...requestBody,
        idempotencyKey: crypto.randomUUID(),
      },
      engineerId,
    ).expect(200);
    expect(duplicateWithNewKey.body.assessment.id).toBe(prepared.body.assessment.id);

    const listed = await read("/assessments?limit=1", engineerId).expect(200);
    expect(listed.body.items).toMatchObject([
      {
        id: prepared.body.assessment.id,
        sourceScenarioRevision: 1,
        status: "awaiting_scientific_authorization",
      },
    ]);
    const detail = await read(`/assessments/${prepared.body.assessment.id}`, engineerId).expect(
      200,
    );
    expect(detail.body.inputSnapshot).toEqual(modelInputs);
    expect(detail.body.inputProvenanceSnapshot).toEqual(inputSources);
    await read(`/assessments/${prepared.body.assessment.id}`, viewerId).expect(200);
    await read("/assessments", userB, foreignOrg)
      .expect(200)
      .then((response) => {
        expect(response.body.items).toEqual([]);
      });
    await read(`/assessments/${prepared.body.assessment.id}`, userB, foreignOrg).expect(404);
    const isolatedRows = await rawContext(userB, foreignOrg, (client) =>
      client.query("SELECT id FROM engineering_assessments WHERE id=$1", [
        prepared.body.assessment.id,
      ]),
    );
    expect(isolatedRows.rows).toEqual([]);

    const updatedScenarioInputs = { ...modelInputs, T_inlet: 999 };
    await send(
      "patch",
      `${scenarioPath}/${scenario.id}`,
      {
        name: scenario.name,
        description: scenario.description,
        modelInputs: updatedScenarioInputs,
        inputSources,
        expectedVersion: 1,
      },
      engineerId,
    ).expect(200);
    const oldSnapshot = await read(
      `/assessments/${prepared.body.assessment.id}`,
      engineerId,
    ).expect(200);
    expect(oldSnapshot.body.sourceScenarioRevision).toBe(1);
    expect(oldSnapshot.body.inputSnapshot.T_inlet).toBe(modelInputs.T_inlet);
    await send(
      "post",
      preparationPath,
      {
        ...requestBody,
        idempotencyKey: crypto.randomUUID(),
      },
      engineerId,
    ).expect(409);

    const incomplete = (
      await send(
        "post",
        scenarioPath,
        {
          name: "Incomplete QA envelope",
          description: "Missing model input.",
          modelInputs: { ...modelInputs, T_inlet: undefined },
          inputSources,
        },
        engineerId,
      ).expect(201)
    ).body;
    const incompleteResponse = await send(
      "post",
      `/projects/${project.id}/assets/${asset.id}/scenarios/${incomplete.id}/assessments`,
      {
        expectedScenarioRevision: 1,
        idempotencyKey: crypto.randomUUID(),
      },
      engineerId,
    ).expect(422);
    expect(incompleteResponse.body.error.code).toBe("ASSESSMENT_INPUTS_INCOMPLETE");

    const noProvenance = (
      await send(
        "post",
        scenarioPath,
        {
          name: "Provenance QA envelope",
          description: "Missing one source note.",
          modelInputs,
          inputSources: Object.fromEntries(
            Object.entries(inputSources).filter(([key]) => key !== "H2S"),
          ),
        },
        engineerId,
      ).expect(201)
    ).body;
    const provenanceResponse = await send(
      "post",
      `/projects/${project.id}/assets/${asset.id}/scenarios/${noProvenance.id}/assessments`,
      {
        expectedScenarioRevision: 1,
        idempotencyKey: crypto.randomUUID(),
      },
      engineerId,
    ).expect(422);
    expect(provenanceResponse.body.error.code).toBe("ASSESSMENT_PROVENANCE_INCOMPLETE");

    await send("post", preparationPath, requestBody, viewerId).expect(403);
    const immutabilityFailure = await rawContext(engineerId, org, (client) =>
      client.query("UPDATE engineering_assessments SET status='completed' WHERE id=$1", [
        prepared.body.assessment.id,
      ]),
    ).then(
      () => null,
      (error: { code?: string }) => error.code,
    );
    expect(immutabilityFailure).toBe("42501");
    const mismatchedSourceSnapshotFailure = await rawContext(engineerId, org, (client) =>
      client.query(
        `INSERT INTO engineering_assessments (
          organisation_id,project_id,asset_id,scenario_id,source_scenario_revision,
          input_snapshot,input_provenance_snapshot,input_snapshot_sha256,model_version,
          status,created_by_user_id,idempotency_key
        ) VALUES ($1,$2,$3,$4,1,$5::jsonb,$6::jsonb,$7,$8,'awaiting_scientific_authorization',$9,$10)`,
        [
          org,
          project.id,
          asset.id,
          scenario.id,
          JSON.stringify({ ...modelInputs, T_inlet: 999 }),
          JSON.stringify(inputSources),
          "0".repeat(64),
          "legacy-v2.1-6dd24a11d145",
          engineerId,
          crypto.randomUUID(),
        ],
      ),
    ).then(
      () => null,
      (error: { code?: string }) => error.code,
    );
    expect(mismatchedSourceSnapshotFailure).toBe("P0003");
    const audit = await owner.query(
      "SELECT metadata FROM audit_events WHERE organisation_id=$1 AND target_id=$2 AND action='engineering.assessment.prepared'",
      [org, prepared.body.assessment.id],
    );
    expect(audit.rows[0]?.metadata).toEqual({ outcome: "success" });
    expect(JSON.stringify(audit.rows[0]?.metadata)).not.toContain("Synthetic QA source");
    const entitlement = await read("/entitlements", engineerId).expect(200);
    expect(
      entitlement.body.decisions.find(
        (decision: { feature: string }) => decision.feature === "predictions.execute",
      ).allowed,
    ).toBe(false);
  });

  it("executes only approved immutable assessments through the restricted worker lifecycle", async () => {
    const modelVersion = "legacy-v2.1-6dd24a11d145";
    const modelInputs = Object.fromEntries(
      modelInputSpecification.map((field, index) => [
        field.name,
        field.name === "insulation" ? 1 : index + 1,
      ]),
    );
    const inputSources = Object.fromEntries(
      modelInputSpecification.map((field) => [field.name, `Synthetic QA source for ${field.name}`]),
    );
    const prepare = async (label: string) => {
      const project = await createProject();
      const asset = (await send("post", "/assets", assetInput(project.id), engineerId).expect(201))
        .body;
      const scenario = (
        await send(
          "post",
          `/assets/${asset.id}/scenarios`,
          {
            name: label,
            description: "Disposable execution lifecycle fixture.",
            modelInputs,
            inputSources,
          },
          engineerId,
        ).expect(201)
      ).body;
      const prepared = await send(
        "post",
        `/projects/${project.id}/assets/${asset.id}/scenarios/${scenario.id}/assessments`,
        {
          expectedScenarioRevision: 1,
          idempotencyKey: crypto.randomUUID(),
        },
        engineerId,
      ).expect(201);
      return prepared.body.assessment as {
        id: string;
        status: string;
        inputSnapshotSha256: string;
      };
    };

    const baselineResponse: InferenceResponse = {
      modelVersion,
      prediction: {
        classification: 1,
        severity: 0.74,
        risk_level: "MEDIUM",
        operational_status: "test fixture text excluded from persistence",
        physics: { max_subcooling: 1.5, hydrate_flag: true },
        transient: {
          time: Array.from({ length: 100 }, (_, index) => index),
          temperature_profile: Array.from({ length: 100 }, (_, index) => 4 + index / 100),
          hydrate_equilibrium: 2.5,
          max_subcooling: 1.5,
          min_temperature: 4,
        },
        insights: [],
        observations: [],
        recommendations: [],
      },
    };
    let behavior: "success" | "unavailable" | "invalid" = "success";
    let inferenceCalls = 0;
    const testEntitlements = {
      async entitlements() {
        return {
          decisions: [
            { feature: "predictions.execute", allowed: true, reason: "disposable test policy" },
          ],
        };
      },
    };
    const engine = createAssessmentExecutionEngine({
      applicationDatabase: engineeringDatabase,
      workerDatabase,
      entitlements: testEntitlements,
      enabled: true,
      environment: "test",
      maxJobsPerCycle: 1,
      workerEntitlement: async () => true,
      inference: {
        async predict() {
          inferenceCalls += 1;
          await new Promise((resolve) => setTimeout(resolve, 35));
          if (behavior === "unavailable") throw new InferenceError("UNAVAILABLE");
          if (behavior === "invalid")
            return {
              ...baselineResponse,
              modelVersion: "legacy-v2.1-000000000000",
            } as InferenceResponse;
          return baselineResponse;
        },
      },
    });
    const identityForEngineer = identity(engineerId);
    const first = await prepare("Execution QA assessment");

    const blockedBySubscription = createAssessmentExecutionEngine({
      applicationDatabase: engineeringDatabase,
      workerDatabase,
      inference: { predict: async () => baselineResponse },
      entitlements: subscriptionService(engineeringDatabase),
      enabled: true,
      environment: "test",
    });
    await expect(
      blockedBySubscription.requestExecution(
        identityForEngineer,
        org,
        first.id,
        crypto.randomUUID(),
      ),
    ).rejects.toMatchObject({ code: "MODEL_VALIDATION_REQUIRED" });
    expect((await read(`/assessments/${first.id}`, engineerId).expect(200)).body.status).toBe(
      "awaiting_scientific_authorization",
    );

    const disabledEngine = createAssessmentExecutionEngine({
      applicationDatabase: engineeringDatabase,
      workerDatabase,
      inference: { predict: async () => baselineResponse },
      entitlements: testEntitlements,
      enabled: false,
      environment: "test",
    });
    await expect(
      disabledEngine.requestExecution(identityForEngineer, org, first.id, crypto.randomUUID()),
    ).rejects.toMatchObject({ code: "ASSESSMENT_EXECUTION_DISABLED" });
    const productionBlockedEngine = createAssessmentExecutionEngine({
      applicationDatabase: engineeringDatabase,
      workerDatabase,
      inference: { predict: async () => baselineResponse },
      entitlements: testEntitlements,
      enabled: true,
      environment: "production",
    });
    await expect(
      productionBlockedEngine.requestExecution(
        identityForEngineer,
        org,
        first.id,
        crypto.randomUUID(),
      ),
    ).rejects.toMatchObject({ code: "ASSESSMENT_EXECUTION_DISABLED" });
    await expect(
      engine.requestExecution(identity(userB), org, first.id, crypto.randomUUID()),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      engine.requestExecution(identity(viewerId), org, first.id, crypto.randomUUID()),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      engine.requestExecution(identityForEngineer, org, first.id, crypto.randomUUID()),
    ).rejects.toMatchObject({ code: "SCIENTIFIC_APPROVAL_REQUIRED" });

    // This approval row is test-only authorization in the disposable cluster. It is
    // explicitly not scientific evidence and is never written to faip_dev.
    await owner.query(
      `INSERT INTO faip_scientific_model_approvals(model_version,status,approval_reference,recorded_by,approved_at)
       VALUES($1,'approved','TEST ONLY — NOT SCIENTIFIC APPROVAL','automated disposable PostgreSQL test',clock_timestamp())`,
      [modelVersion],
    );
    expect(
      (
        await owner.query("SELECT public.faip_assessment_model_is_approved($1) AS approved", [
          modelVersion,
        ])
      ).rows[0].approved,
    ).toBe(true);
    expect(
      (
        await workerDatabase.pool.query(
          "SELECT public.faip_assessment_model_is_approved($1) AS approved",
          [modelVersion],
        )
      ).rows[0].approved,
    ).toBe(true);
    const safeOutputFixture = {
      modelVersion,
      classification: 1,
      severity: 0.74,
      riskLabel: "MEDIUM",
      hydrateFlag: true,
      maxSubcooling: 1.5,
      transient: {
        time: baselineResponse.prediction.transient.time,
        temperatureProfile: baselineResponse.prediction.transient.temperature_profile,
        hydrateEquilibrium: baselineResponse.prediction.transient.hydrate_equilibrium,
        maxSubcooling: baselineResponse.prediction.transient.max_subcooling,
        minTemperature: baselineResponse.prediction.transient.min_temperature,
      },
    };
    expect(
      (
        await owner.query("SELECT public.faip_assessment_output_valid($1,$2::jsonb) AS valid", [
          modelVersion,
          JSON.stringify(safeOutputFixture),
        ])
      ).rows[0].valid,
    ).toBe(true);
    const deferredForEntitlement = await prepare("Worker entitlement recheck QA");
    const deferredRequestId = crypto.randomUUID();
    await engine.requestExecution(
      identityForEngineer,
      org,
      deferredForEntitlement.id,
      deferredRequestId,
    );
    const blockedWorker = createAssessmentExecutionEngine({
      applicationDatabase: engineeringDatabase,
      workerDatabase,
      inference: { predict: async () => baselineResponse },
      entitlements: testEntitlements,
      enabled: true,
      environment: "test",
      workerEntitlement: async () => false,
      maxJobsPerCycle: 1,
    });
    const callsBeforeWorkerGate = inferenceCalls;
    expect((await blockedWorker.runCycle()).deferred).toBe(1);
    expect(inferenceCalls).toBe(callsBeforeWorkerGate);
    const deferredRecord = await read(`/assessments/${deferredForEntitlement.id}`, engineerId);
    expect(deferredRecord.status, JSON.stringify(deferredRecord.body)).toBe(200);
    expect(deferredRecord.body.status).toBe("awaiting_scientific_authorization");
    const requeuedForEntitlement = await engine.requestExecution(
      identityForEngineer,
      org,
      deferredForEntitlement.id,
      deferredRequestId,
    );
    expect(requeuedForEntitlement.status).toBe("queued");
    const resumedCycle = await engine.runCycle();
    expect(resumedCycle.completed, JSON.stringify(resumedCycle)).toBe(1);

    const requestId = crypto.randomUUID();
    const queued = await engine.requestExecution(identityForEngineer, org, first.id, requestId);
    expect(queued).toMatchObject({ status: "queued", queued: true });
    expect(
      await engine.requestExecution(identityForEngineer, org, first.id, requestId),
    ).toMatchObject({ status: "queued", queued: true });
    await expect(
      engine.requestExecution(identityForEngineer, org, first.id, crypto.randomUUID()),
    ).rejects.toMatchObject({ code: "ASSESSMENT_EXECUTION_CONFLICT" });

    const simultaneous = await Promise.all([engine.runCycle(), engine.runCycle()]);
    expect(inferenceCalls).toBe(callsBeforeWorkerGate + 2);
    expect(simultaneous.reduce((sum, cycle) => sum + cycle.completed, 0)).toBe(1);
    const completed = await read(`/assessments/${first.id}`, engineerId).expect(200);
    expect(completed.body).toMatchObject({
      status: "completed",
      modelVersion,
      inputSnapshotSha256: first.inputSnapshotSha256,
      modelOutputSnapshot: {
        modelVersion,
        classification: 1,
        severity: 0.74,
        riskLabel: "MEDIUM",
        hydrateFlag: true,
        maxSubcooling: 1.5,
      },
    });
    expect(completed.body.modelOutputSnapshot.transient.time).toHaveLength(100);
    expect(JSON.stringify(completed.body.modelOutputSnapshot)).not.toContain("operational_status");
    const completedSnapshot = completed.body.modelOutputSnapshot;
    const staleCompletedMutation = await workerDatabase.pool
      .query("select public.faip_assessment_complete($1::uuid,$2::uuid,$3,$4::jsonb)", [
        first.id,
        crypto.randomUUID(),
        first.inputSnapshotSha256,
        JSON.stringify(completedSnapshot),
      ])
      .then(
        () => null,
        (error: { code?: string }) => error.code,
      );
    expect(staleCompletedMutation).toBe("P0003");
    expect(
      (await read(`/assessments/${first.id}`, engineerId).expect(200)).body.modelOutputSnapshot,
    ).toEqual(completedSnapshot);

    const retry = await prepare("Transient worker failure QA");
    await engine.requestExecution(identityForEngineer, org, retry.id, crypto.randomUUID());
    behavior = "unavailable";
    const failedAttempt = await engine.runCycle();
    expect(failedAttempt.failed).toBe(1);
    const queuedForRetry = (await read(`/assessments/${retry.id}`, engineerId).expect(200)).body;
    expect(queuedForRetry).toMatchObject({
      status: "queued",
      completedAt: null,
      modelOutputSnapshot: null,
      failureCode: null,
    });
    expect(queuedForRetry.executionMetadata.attemptCount).toBe(1);
    behavior = "success";
    await new Promise((resolve) => setTimeout(resolve, 1100));
    expect((await engine.runCycle()).completed).toBe(1);
    const retried = (await read(`/assessments/${retry.id}`, engineerId).expect(200)).body;
    expect(retried.status).toBe("completed");
    expect(retried.executionMetadata.attemptCount).toBe(2);

    const invalid = await prepare("Invalid model response QA");
    await engine.requestExecution(identityForEngineer, org, invalid.id, crypto.randomUUID());
    behavior = "invalid";
    expect((await engine.runCycle()).failed).toBe(1);
    const rejectedResponse = (await read(`/assessments/${invalid.id}`, engineerId).expect(200))
      .body;
    expect(rejectedResponse).toMatchObject({
      status: "failed",
      failureCode: "INVALID_MODEL_RESPONSE",
      failureMessage: "The assessment could not be completed.",
      modelOutputSnapshot: null,
    });

    const stale = await prepare("Stale lease QA");
    await engine.requestExecution(identityForEngineer, org, stale.id, crypto.randomUUID());
    const oldLease = crypto.randomUUID();
    const oldClaim = await workerDatabase.pool.query<{ id: string }>(
      "select id from public.faip_assessment_claim($1::uuid,$2::integer)",
      [oldLease, 1],
    );
    expect(oldClaim.rows[0]?.id).toBe(stale.id);
    await new Promise((resolve) => setTimeout(resolve, 1100));
    const newLease = crypto.randomUUID();
    const reclaimed = await workerDatabase.pool.query<{ id: string }>(
      "select id from public.faip_assessment_claim($1::uuid,$2::integer)",
      [newLease, 30],
    );
    expect(reclaimed.rows[0]?.id).toBe(stale.id);
    const oldCompletion = await workerDatabase.pool
      .query("select public.faip_assessment_complete($1::uuid,$2::uuid,$3,$4::jsonb)", [
        stale.id,
        oldLease,
        stale.inputSnapshotSha256,
        JSON.stringify(completedSnapshot),
      ])
      .then(
        () => null,
        (error: { code?: string }) => error.code,
      );
    expect(oldCompletion).toBe("P0003");
    await workerDatabase.pool.query("select public.faip_assessment_release($1::uuid,$2::uuid)", [
      stale.id,
      newLease,
    ]);
    expect((await read(`/assessments/${stale.id}`, engineerId).expect(200)).body.status).toBe(
      "awaiting_scientific_authorization",
    );

    const runtimeUpdate = await runtime.pool
      .query("UPDATE engineering_assessments SET status='completed' WHERE id=$1", [first.id])
      .then(
        () => null,
        (error: { code?: string }) => error.code,
      );
    expect(runtimeUpdate).toBe("42501");
    expect(
      (await read("/entitlements", engineerId).expect(200)).body.decisions.find(
        (decision: { feature: string }) => decision.feature === "predictions.execute",
      ).allowed,
    ).toBe(false);
  });
});

describe("restricted internal assessment demonstration in disposable PostgreSQL", () => {
  it("authorizes only the exact baseline, operator and workspace without scientific approval", async () => {
    // Prior scientific lifecycle test uses an explicit TEST ONLY approval. This
    // separate pathway must prove it operates with no approval records at all.
    await owner.query("DELETE FROM faip_scientific_model_approvals");
    const demo = createRestrictedAssessmentDemo({
      applicationDatabase: runtime,
      workerDatabase,
      environment: "test",
      disposable: true,
    });
    expect(() =>
      createRestrictedAssessmentDemo({
        applicationDatabase: runtime,
        workerDatabase,
        environment: "production",
        disposable: true,
      }),
    ).toThrow("disposable");
    const fixtureName = (await owner.query("select current_database() as name")).rows[0].name;
    await installRestrictedAssessmentDemo({
      owner,
      databaseName: fixtureName,
      operatorId: userA,
      organisationId: orgA,
      expiresAt: new Date(Date.now() + 3600000),
      disposable: true,
    });
    expect((await demo.discovery(identity(userA), orgA)).available).toBe(true);
    expect((await demo.discovery(identity(userB), orgB)).available).toBe(false);
    await expect(demo.discovery(identity(userB), orgA)).rejects.toMatchObject({ status: 404 });
    const app = createApp({
      env: validateServerEnv({
        NODE_ENV: "test",
        DATABASE_URL: runtimeUrl,
        FRONTEND_ORIGIN: "http://localhost:5173",
        LOG_LEVEL: "silent",
      }),
      database: runtime,
      authentication: { resolveIdentity: async () => identity(userA) },
    });
    const post = (path: string, body: object) =>
      request(app)
        .post(`/api/v1/organisations/${orgA}${path}`)
        .set("Origin", "http://localhost:5173")
        .send(body);
    const project = (
      await post("/projects", {
        name: "Internal demonstration",
        description: "",
        status: "draft",
      }).expect(201)
    ).body;
    const asset = (
      await post("/assets", {
        projectId: project.id,
        identifier: "DEMO-" + randomBytes(4).toString("hex"),
        name: "Synthetic automated test asset",
        description: "Transport fixture only; not model geometry",
        assetType: "flowline",
        status: "draft",
        material: "Synthetic QA",
        insulation: "",
        specifications: {
          lengthM: 1000,
          outerDiameterMm: 200,
          wallThicknessMm: 10,
          designPressureBarg: 100,
          designTemperatureC: 40,
          waterDepthM: 0,
        },
      }).expect(201)
    ).body;
    const sources = Object.fromEntries(
      modelInputSpecification.map(({ name }) => [
        name,
        "Original source baseline, internal test only.",
      ]),
    );
    const prepare = async (name: string, inputs: object = MODEL_DEMO_BASELINE) => {
      const scenario = (
        await post(`/assets/${asset.id}/scenarios`, {
          name,
          description: "",
          modelInputs: inputs,
          inputSources: sources,
        }).expect(201)
      ).body;
      return (
        await post(
          `/projects/${project.id}/assets/${asset.id}/scenarios/${scenario.id}/assessments`,
          {
            expectedScenarioRevision: 1,
            idempotencyKey: crypto.randomUUID(),
          },
        ).expect(201)
      ).body.assessment;
    };
    const output: InferenceResponse = {
      modelVersion: MODEL_DEMO_MODEL_VERSION,
      prediction: {
        classification: 1,
        severity: 7.25,
        risk_level: "MEDIUM",
        operational_status: "excluded",
        physics: { hydrate_flag: true, max_subcooling: 2 },
        transient: {
          time: Array.from({ length: 100 }, (_, i) => i),
          temperature_profile: Array.from({ length: 100 }, () => 4),
          hydrate_equilibrium: 6,
          max_subcooling: 2,
          min_temperature: 4,
        },
        insights: [],
        observations: [],
        recommendations: ["excluded"],
      },
    };
    let calls = 0;
    let revokeInFlight = false;
    const engine = createAssessmentExecutionEngine({
      applicationDatabase: runtime,
      workerDatabase,
      environment: "test",
      enabled: true,
      restrictedDemo: demo,
      entitlements: subscriptionService(runtime),
      maxJobsPerCycle: 1,
      inference: {
        async predict(inputs) {
          calls++;
          expect(inputs).toEqual(MODEL_DEMO_BASELINE);
          if (revokeInFlight)
            await owner.query(
              "UPDATE faip_internal_demo_grants SET expires_at=now()-interval '1 second'",
            );
          return output;
        },
      },
    });
    const first = await prepare("Baseline");
    const changed = await prepare("Not approved inputs", {
      ...MODEL_DEMO_BASELINE,
      T_inlet: MODEL_DEMO_BASELINE.T_inlet + 1,
    });
    await expect(
      engine.requestExecution(identity(userA), orgA, changed.id, crypto.randomUUID()),
    ).rejects.toMatchObject({ code: "MODEL_VALIDATION_REQUIRED" });
    await expect(
      engine.requestExecution(identity(userB), orgA, first.id, crypto.randomUUID()),
    ).rejects.toMatchObject({ status: 404 });
    const key = crypto.randomUUID();
    expect((await engine.requestExecution(identity(userA), orgA, first.id, key)).queued).toBe(true);
    expect((await engine.requestExecution(identity(userA), orgA, first.id, key)).queued).toBe(true);
    expect((await engine.runCycle()).completed).toBe(1);
    expect(calls).toBe(1);
    expect((await engine.requestExecution(identity(userA), orgA, first.id, key)).status).toBe(
      "completed",
    );
    const saved = (
      await request(app).get(`/api/v1/organisations/${orgA}/assessments/${first.id}`).expect(200)
    ).body;
    expect(saved.executionMetadata.demoOnly).toBe(true);
    expect(saved.modelOutputSnapshot.severity).toBe(7.25);
    expect(JSON.stringify(saved.modelOutputSnapshot)).not.toContain("excluded");
    const second = await prepare("Revocation during inference");
    await engine.requestExecution(identity(userA), orgA, second.id, crypto.randomUUID());
    revokeInFlight = true;
    expect((await engine.runCycle()).deferred).toBe(1);
    expect(
      (await request(app).get(`/api/v1/organisations/${orgA}/assessments/${second.id}`).expect(200))
        .body,
    ).toMatchObject({ status: "awaiting_scientific_authorization", modelOutputSnapshot: null });
    expect((await demo.discovery(identity(userA), orgA)).available).toBe(false);
    expect(
      (await owner.query("select count(*)::int as n from faip_scientific_model_approvals")).rows[0]
        .n,
    ).toBe(0);
    expect(
      (
        await owner.query("select public.faip_assessment_model_is_approved($1) as approved", [
          MODEL_DEMO_MODEL_VERSION,
        ])
      ).rows[0].approved,
    ).toBe(false);
    const privileges = await workerDatabase.pool.query(
      "SELECT has_table_privilege(current_user,'faip_internal_demo_grants','SELECT') as grants,has_table_privilege(current_user,'faip_internal_demo_assessments','SELECT') as mappings",
    );
    expect(privileges.rows[0]).toEqual({ grants: false, mappings: false });
    const prod = createAssessmentExecutionEngine({
      applicationDatabase: runtime,
      workerDatabase,
      environment: "production",
      enabled: true,
      inference: { predict: async () => output },
      entitlements: subscriptionService(runtime),
      restrictedDemo: demo,
    });
    await expect(prod.requestExecution(identity(userA), orgA, first.id, key)).rejects.toMatchObject(
      { code: "ASSESSMENT_EXECUTION_DISABLED" },
    );
  });
});

describe("database readiness migration coverage", () => {
  it("rejects readiness if a required Phase 2B scenario table is missing", async () => {
    // This mutates only the per-run embedded PostgreSQL database, after all other
    // integration cases. The harness removes that database during afterAll.
    await owner.query("DROP TABLE public.operating_scenarios CASCADE");
    await expect(checkDatabase(runtime)).rejects.toThrow(
      "Unsafe runtime role or incomplete required schema/migrations",
    );
    const app = createApp({
      env: validateServerEnv({ NODE_ENV: "test", LOG_LEVEL: "silent", DATABASE_URL: runtimeUrl }),
      database: runtime,
    });
    const readiness = await request(app).get("/api/v1/health/ready").expect(503);
    expect(readiness.body).toMatchObject({ status: "unavailable", database: "unavailable" });
  });
});
