// Disposable manual browser fixture only. Never imported by server.ts.
import EmbeddedPostgres from "embedded-postgres";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { randomBytes } from "node:crypto";
import { createServer } from "node:net";
import { spawn } from "node:child_process";
import pg from "pg";
import { migrateLocalDatabase } from "../../apps/api/src/database/migrate.js";
import { createDatabase, checkDatabase } from "../../apps/api/src/database/client.js";
import { checkIdentityDatabase } from "../../apps/api/src/database/identity-health.js";
import { createAuthentication } from "../../apps/api/src/modules/auth/better-auth.js";
import { createLogger } from "../../apps/api/src/shared/logger.js";
import { createApp } from "../../apps/api/src/app.js";
import { validateServerEnv } from "../../apps/api/src/config/env.js";
import { createInferenceClient } from "../../apps/api/src/integrations/inference.js";
import { listen, shutdown } from "../../apps/api/src/shared/lifecycle.js";
import type { AuthMail } from "../../apps/api/src/integrations/mail.js";
async function freePort() {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Port unavailable");
  await new Promise<void>((resolve) => server.close(() => resolve()));
  return address.port;
}
const directory = await mkdtemp(join(tmpdir(), "faip-browser-qa-"));
const [databasePort, apiPort, frontendPort] = await Promise.all([
  freePort(),
  freePort(),
  freePort(),
]);
const password = randomBytes(32).toString("hex"),
  name = `faip_test_${randomBytes(8).toString("hex")}`;
const cluster = new EmbeddedPostgres({
  databaseDir: join(directory, "cluster"),
  user: "qa_owner",
  password,
  port: databasePort,
  persistent: true,
  authMethod: "scram-sha-256",
  postgresFlags: ["-h", "127.0.0.1", "-c", "io_method=sync"],
  onLog: () => {},
  onError: () => {},
});
await cluster.initialise();
await cluster.start();
await cluster.createDatabase(name);
const ownerUrl = `postgres://qa_owner:${password}@127.0.0.1:${databasePort}/${name}`;
await migrateLocalDatabase(ownerUrl);
const owner = new pg.Client({ connectionString: ownerUrl });
await owner.connect();
for (const [login, role] of [
  ["qa_app", "faip_runtime"],
  ["qa_identity", "faip_auth"],
]) {
  const command = await owner.query(
    "SELECT format('CREATE ROLE %I LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS PASSWORD %L', $1::text,$2::text) statement",
    [login, password],
  );
  await owner.query(command.rows[0].statement);
  await owner.query(`GRANT ${role} TO ${login}`);
}
await owner.end();
const runtime = createDatabase(`postgres://qa_app:${password}@127.0.0.1:${databasePort}/${name}`),
  identity = createDatabase(`postgres://qa_identity:${password}@127.0.0.1:${databasePort}/${name}`);
await checkDatabase(runtime);
await checkIdentityDatabase(identity);

// Evidence-only diagnostic: capture undefined-function errors from this disposable runtime.
runtime.pool.on("acquire", (client: any) => {
  if (client.__m01Wrapped) return;
  client.__m01Wrapped = true;
  const original = client.query;
  client.query = function (...args: any[]) {
    const result = original.apply(this, args);
    if (result && typeof result.catch === "function") return result.catch((error: any) => {
      if (error.code === "42883") {
        const safe = { code: error.code, message: error.message };
        console.info("M01_DATABASE_DIAGNOSTIC " + JSON.stringify(safe));
        void writeFile(resolve("../../evidence/faip-m01-planning/database-cause.json"), JSON.stringify(safe, null, 2));
      }
      throw error;
    });
    return result;
  };
});

const frontend = `http://127.0.0.1:${frontendPort}`;
const modelDemo = process.argv.includes("--model-demo");
const inferenceUrl = process.env["INFERENCE_INTERNAL_URL"];
const inferenceToken = process.env["INFERENCE_SERVICE_TOKEN"];
if (modelDemo && (!inferenceUrl || !inferenceToken))
  throw new Error("Disposable model demonstration requires private inference service configuration");
const env = validateServerEnv({
  NODE_ENV: "test",
  DATABASE_URL: `postgres://qa_app:${password}@127.0.0.1:${databasePort}/${name}`,
  AUTH_PROVIDER: "better-auth",
  AUTH_DATABASE_URL: `postgres://qa_identity:${password}@127.0.0.1:${databasePort}/${name}`,
  AUTH_BASE_URL: frontend,
  FRONTEND_ORIGIN: frontend,
  BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
  LOG_LEVEL: "silent",
  INFERENCE_DEMO_ENABLED: modelDemo ? "true" : "false",
  ...(modelDemo && inferenceUrl && inferenceToken
    ? { INFERENCE_INTERNAL_URL: inferenceUrl, INFERENCE_SERVICE_TOKEN: inferenceToken }
    : {}),
});
const mails: AuthMail[] = [];
const mailer = {
  async send(message: AuthMail) {
    mails.push(message);
    await writeFile(join(directory, "inbox.json"), JSON.stringify(mails), { mode: 0o600 });
  },
};
const integration = createAuthentication(env, identity, mailer, createLogger("silent"));
for (const [email, display] of [
  ["qa-owner@faip.example", "QA Owner"],
  ["qa-colleague@faip.example", "QA Colleague"],
]) {
  const body = {
    privacyAccepted: true,
    email: email!,
    name: display!,
    password: "Local-QA-password-2026!",
    callbackURL: `${frontend}/verify-email`,
  };
  await integration.auth.api.signUpEmail({ body });
  await integration.emailVerification.process(email!);
  const verification = mails
    .filter((mail) => mail.to === email && mail.kind === "verification")
    .at(-1)!;
  if (!verification.code || (await integration.emailVerification.process(email!, verification.code)) !== "verified")
    throw new Error("Disposable QA account verification failed");
}
// Explicit opt-in for disposable Phase 6 QA only; never imported by the API.
if (process.argv.includes("--admin")) {
  const operator = new pg.Client({ connectionString: ownerUrl });
  await operator.connect();
  try {
    await operator.query(
      "INSERT INTO platform_administrators(user_id,reason_code) SELECT id,'LOCAL_QA' FROM users WHERE email='qa-owner@faip.example'",
    );
  } finally {
    await operator.end();
  }
}
const server = await listen(
  createApp({
    env,
    database: runtime,
    authIntegration: integration,
    mailer,
    ...(modelDemo && inferenceUrl && inferenceToken
      ? { inferenceClient: createInferenceClient({
          internalUrl: inferenceUrl,
          serviceToken: inferenceToken,
          timeoutMs: env.INFERENCE_TIMEOUT_MS,
        }) }
      : {}),
  }),
  apiPort,
  "127.0.0.1",
);
const web = spawn(
  process.execPath,
  [
    resolve("../../node_modules/vite/bin/vite.js"),
    "--host",
    "127.0.0.1",
    "--port",
    String(frontendPort),
    "--strictPort",
  ],
  {
    cwd: resolve("../web"),
    env: {
      ...process.env,
      NODE_ENV: "development",
      API_INTERNAL_URL: `http://127.0.0.1:${apiPort}`,
    },
    stdio: "ignore",
    windowsHide: true,
  },
);
let closed = false;
async function close() {
  if (closed) return;
  closed = true;
  web.kill();
  await shutdown(server, async () => {
    await Promise.all([runtime.close(), identity.close()]);
  });
  await cluster.stop();
  if (directory.startsWith(join(tmpdir(), "faip-browser-qa-")))
    await rm(directory, { recursive: true, force: true });
  console.info("Disposable browser fixture stopped");
  process.exit(0);
}
process.once("SIGINT", () => void close());
process.once("SIGTERM", () => void close());
process.stdin.on("data", (data) => {
  if (data.toString().trim() === "stop") void close();
  if (data.toString().trim() === "warn-qa-sessions") {
    void identity.pool.query("UPDATE auth_sessions SET updated_at=now()-interval '28 minutes 30 seconds'")
      .then(() => console.info("Disposable QA sessions nearing idle expiry"));
  }
  if (data.toString().trim() === "idle-expire-qa-sessions") {
    void identity.pool.query("UPDATE auth_sessions SET updated_at=now()-interval '31 minutes'")
      .then(() => console.info("Disposable QA sessions idle-expired"));
  }
  if (data.toString().trim() === "absolute-expire-qa-sessions") {
    void identity.pool.query("UPDATE auth_sessions SET created_at=now()-interval '13 hours',updated_at=now(),expires_at=now()+interval '1 day'")
      .then(() => console.info("Disposable QA sessions absolute-expired"));
  }
  if (data.toString().trim() === "expire-qa-sessions") {
    void identity.pool.query("UPDATE auth_sessions SET expires_at=now()-interval '1 minute'")
      .then(() => console.info("Disposable QA sessions expired"))
      .catch(() => console.error("Disposable QA expiry failed"));
  }
});
setTimeout(() => void close(), 20 * 60 * 1000).unref();
for (let i = 0; i < 50; i++) {
  try {
    const response = await fetch(`${frontend}/login`, { signal: AbortSignal.timeout(3000) });
    if (response.ok) {
      console.info(
        JSON.stringify({ status: "ready", frontend, inbox: join(directory, "inbox.json") }),
      );
      break;
    }
  } catch {
    /* Wait only for this fixture's frontend. */
  }
  await new Promise((resolve) => setTimeout(resolve, 200));
}
