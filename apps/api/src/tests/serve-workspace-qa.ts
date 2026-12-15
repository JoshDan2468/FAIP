// Disposable manual browser fixture only. Never imported by server.ts.
import EmbeddedPostgres from "embedded-postgres";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { createMailer } from "../integrations/mail.js";
import { restrictExternalTestMailer } from "./external-email-policy.js";
import { randomBytes } from "node:crypto";
import { createServer } from "node:net";
import { spawn } from "node:child_process";
import pg from "pg";
import { migrateLocalDatabase } from "../database/migrate.js";
import { createDatabase, checkDatabase } from "../database/client.js";
import { checkIdentityDatabase } from "../database/identity-health.js";
import { createAuthentication } from "../modules/auth/better-auth.js";
import { createLogger } from "../shared/logger.js";
import { createApp } from "../app.js";
import { validateServerEnv } from "../config/env.js";
import { createInferenceClient } from "../integrations/inference.js";
import { listen, shutdown } from "../shared/lifecycle.js";
import type { AuthMail } from "../integrations/mail.js";
import { organisationService } from "../modules/organisations/service.js";
import { subscriptionService } from "../modules/subscriptions/service.js";
import { createAssessmentExecutionEngine, checkAssessmentWorkerDatabase } from "../modules/assessments/execution.js";
import { createRestrictedAssessmentDemo } from "../modules/assessments/restricted-demo.js";
import { installRestrictedAssessmentDemo } from "./install-restricted-demo.js";
const restrictedAssessmentDemoEnabled = process.argv.includes("--restricted-assessment-demo");
if (restrictedAssessmentDemoEnabled && (process.argv.includes("--external-email") || process.argv.includes("--admin")))
  throw new Error("Restricted assessment fixture uses local capture and ordinary engineering accounts only");
async function freePort() {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Port unavailable");
  await new Promise<void>((resolve) => server.close(() => resolve()));
  return address.port;
}
// External delivery is opt-in and never consumes persistent database configuration.
const externalEmail = process.argv.includes("--external-email");
const smtpKeys = [
  "SMTP_HOST",
  "SMTP_PORT",
  "SMTP_SECURE",
  "SMTP_USER",
  "SMTP_PASSWORD",
  "MAIL_FROM",
  "MAIL_FROM_NAME",
] as const;
const smtpSettings: Record<string, string> = {};
let approvedRecipients: string[] = [];
if (externalEmail) {
  const recipientFile = process.env["FAIP_APPROVED_RECIPIENTS_FILE"];
  if (!recipientFile) throw new Error("External email requires a private approved-recipient file");
  approvedRecipients = JSON.parse(readFileSync(recipientFile, "utf8"));
  const local = parseEnv(readFileSync(resolve(".env.local"), "utf8"));
  for (const key of smtpKeys) {
    const value = process.env[key] ?? local[key];
    if (value !== undefined) smtpSettings[key] = value;
  }
  // Fail before creating a temporary database if the recipient boundary is invalid.
  restrictExternalTestMailer({ async send() {} }, approvedRecipients);
  if (
    smtpSettings.SMTP_HOST !== "in-v3.mailjet.com" ||
    smtpSettings.SMTP_SECURE !== "true" ||
    !smtpSettings.SMTP_USER ||
    !smtpSettings.SMTP_PASSWORD ||
    !smtpSettings.MAIL_FROM
  )
    throw new Error("Explicit authenticated TLS Mailjet configuration is required");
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
  ...(restrictedAssessmentDemoEnabled ? [["qa_worker", "faip_assessment_worker"]] : []),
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
const frontendHost = process.env["FAIP_FRONTEND_HOST"] ?? "127.0.0.1";
if (!["127.0.0.1", "localhost"].includes(frontendHost))
  throw new Error("Disposable frontend must remain loopback-only");
const frontend = `http://${frontendHost}:${frontendPort}`;
const modelDemo = process.argv.includes("--model-demo");
const inferenceUrl = process.env["INFERENCE_INTERNAL_URL"];
const inferenceToken = process.env["INFERENCE_SERVICE_TOKEN"];
if ((modelDemo || restrictedAssessmentDemoEnabled) && (!inferenceUrl || !inferenceToken))
  throw new Error(
    "Disposable model demonstration requires private inference service configuration",
  );
const env = validateServerEnv({
  ...smtpSettings,
  NODE_ENV: "test",
  DATABASE_URL: `postgres://qa_app:${password}@127.0.0.1:${databasePort}/${name}`,
  AUTH_PROVIDER: "better-auth",
  AUTH_DATABASE_URL: `postgres://qa_identity:${password}@127.0.0.1:${databasePort}/${name}`,
  AUTH_BASE_URL: frontend,
  FRONTEND_ORIGIN: frontend,
  BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
  LOG_LEVEL: "silent",
  INFERENCE_DEMO_ENABLED: modelDemo ? "true" : "false",
  ...((modelDemo || restrictedAssessmentDemoEnabled) && inferenceUrl && inferenceToken
    ? { INFERENCE_INTERNAL_URL: inferenceUrl, INFERENCE_SERVICE_TOKEN: inferenceToken }
    : {}),
});
const mails: AuthMail[] = [];
const capturedMailer = {
  async send(message: AuthMail) {
    mails.push(message);
    await writeFile(join(directory, "inbox.json"), JSON.stringify(mails), { mode: 0o600 });
  },
};
const mailer = externalEmail
  ? restrictExternalTestMailer(createMailer(env, createLogger("info")), approvedRecipients)
  : capturedMailer;
const integration = createAuthentication(env, identity, mailer, createLogger("silent"));
for (const [email, display] of externalEmail
  ? []
  : [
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
  if (
    !verification.code ||
    (await integration.emailVerification.process(email!, verification.code)) !== "verified"
  )
    throw new Error("Disposable QA account verification failed");
}
const inference = (modelDemo || restrictedAssessmentDemoEnabled) && inferenceUrl && inferenceToken
  ? createInferenceClient({ internalUrl: inferenceUrl, serviceToken: inferenceToken, timeoutMs: env.INFERENCE_TIMEOUT_MS })
  : undefined;
let worker: ReturnType<typeof createDatabase> | undefined;
let restrictedDemo: ReturnType<typeof createRestrictedAssessmentDemo> | undefined;
let execution: ReturnType<typeof createAssessmentExecutionEngine> | undefined;
let workerTimer: ReturnType<typeof setInterval> | undefined;
let workerBusy = false;
if (restrictedAssessmentDemoEnabled && inference) {
  worker = createDatabase(`postgres://qa_worker:${password}@127.0.0.1:${databasePort}/${name}`);
  await checkAssessmentWorkerDatabase(worker);
  const operator = new pg.Client({ connectionString: ownerUrl });
  await operator.connect();
  try {
    const account = await operator.query<{ id: string }>("SELECT id FROM users WHERE email='qa-owner@faip.example'");
    const userId = account.rows[0]!.id;
    const identityForSetup = { userId, sessionId: "disposable-fixture-setup", expiresAt: new Date(Date.now() + 60000).toISOString() };
    await integration.completeAccountSetup(identityForSetup);
    const workspaceId = await organisationService(runtime, mailer, frontend).provisionPersonalWorkspace(identityForSetup);
    await installRestrictedAssessmentDemo({ owner: operator, databaseName: name, operatorId: userId, organisationId: workspaceId,
      expiresAt: new Date(Date.now() + 8 * 3600000 - 1000), disposable: true });
    await writeFile(join(directory, "restricted-demo-fixture.json"), JSON.stringify({ operatorId: userId, organisationId: workspaceId,
      approvalRecords: Number((await operator.query("select count(*)::int as n from faip_scientific_model_approvals")).rows[0].n) }), { mode: 0o600 });
  } finally { await operator.end(); }
  restrictedDemo = createRestrictedAssessmentDemo({ applicationDatabase: runtime, workerDatabase: worker, environment: "test", disposable: true });
  execution = createAssessmentExecutionEngine({ applicationDatabase: runtime, workerDatabase: worker, inference,
    entitlements: subscriptionService(runtime), enabled: true, environment: "test", restrictedDemo, maxJobsPerCycle: 1 });
  workerTimer = setInterval(() => {
    if (workerBusy) return;
    workerBusy = true;
    void execution!.runCycle().catch(() => console.error("Restricted assessment worker cycle unavailable"))
      .finally(() => { workerBusy = false; });
  }, 500);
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
    ...(inference ? { inferenceClient: inference } : {}),
    ...(execution ? { assessmentExecution: execution, restrictedAssessmentDemo: restrictedDemo } : {}),
  }),
  apiPort,
  "127.0.0.1",
);
const web = spawn(
  process.execPath,
  [
    resolve("../../node_modules/vite/bin/vite.js"),
    "--host",
    frontendHost,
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
  if (workerTimer) clearInterval(workerTimer);
  web.kill();
  await shutdown(server, async () => {
    await Promise.all([runtime.close(), identity.close(), worker?.close()]);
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
    void identity.pool
      .query("UPDATE auth_sessions SET updated_at=now()-interval '28 minutes 30 seconds'")
      .then(() => console.info("Disposable QA sessions nearing idle expiry"));
  }
  if (data.toString().trim() === "idle-expire-qa-sessions") {
    void identity.pool
      .query("UPDATE auth_sessions SET updated_at=now()-interval '31 minutes'")
      .then(() => console.info("Disposable QA sessions idle-expired"));
  }
  if (data.toString().trim() === "absolute-expire-qa-sessions") {
    void identity.pool
      .query(
        "UPDATE auth_sessions SET created_at=now()-interval '13 hours',updated_at=now(),expires_at=now()+interval '1 day'",
      )
      .then(() => console.info("Disposable QA sessions absolute-expired"));
  }
  if (data.toString().trim() === "expire-qa-sessions") {
    void identity.pool
      .query("UPDATE auth_sessions SET expires_at=now()-interval '1 minute'")
      .then(() => console.info("Disposable QA sessions expired"))
      .catch(() => console.error("Disposable QA expiry failed"));
  }
});
setTimeout(() => void close(), restrictedAssessmentDemoEnabled ? 8 * 3600000 : 20 * 60 * 1000).unref();
for (let i = 0; i < 50; i++) {
  try {
    const response = await fetch(`${frontend}/login`, { signal: AbortSignal.timeout(3000) });
    if (response.ok) {
      console.info(
        JSON.stringify({
          status: "ready",
          frontend,
          emailMode: externalEmail ? "external-mailjet-restricted" : "local-capture",
          ...(restrictedAssessmentDemoEnabled ? { restrictedAssessmentDemo: true } : {}),
          ...(externalEmail ? {} : { inbox: join(directory, "inbox.json") }),
        }),
      );
      break;
    }
  } catch {
    /* Wait only for this fixture's frontend. */
  }
  await new Promise((resolve) => setTimeout(resolve, 200));
}
