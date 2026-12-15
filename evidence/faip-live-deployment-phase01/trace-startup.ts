// Read-only startup-stage trace for local diagnosis. It intentionally emits
// only the failed stage and safe error metadata; no DSNs, credentials, tokens,
// recipient addresses, or error messages are written.
import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { createApp } from "../../apps/api/src/app.js";
import { validateServerEnv } from "../../apps/api/src/config/env.js";
import { checkDatabase, createDatabase } from "../../apps/api/src/database/client.js";
import { checkIdentityDatabase } from "../../apps/api/src/database/identity-health.js";
import { createMailer } from "../../apps/api/src/integrations/mail.js";
import { createAuthentication } from "../../apps/api/src/modules/auth/better-auth.js";
import { createPaddleAdapter } from "../../apps/api/src/modules/subscriptions/provider.js";
import { checkPaymentsDatabase } from "../../apps/api/src/modules/subscriptions/sandbox.js";
import { createInferenceClient } from "../../apps/api/src/integrations/inference.js";
import { createLogger } from "../../apps/api/src/shared/logger.js";
import { listen, shutdown } from "../../apps/api/src/shared/lifecycle.js";

type Result = { ok: boolean; stage: string; errorName?: string; errorCode?: string };
const result: Result = { ok: false, stage: "load-env" };
let runtime: ReturnType<typeof createDatabase> | undefined;
let identity: ReturnType<typeof createDatabase> | undefined;
let payment: ReturnType<typeof createDatabase> | undefined;
let server: Awaited<ReturnType<typeof listen>> | undefined;
try {
  if (existsSync(".env.local")) loadEnvFile(".env.local");
  const logger = createLogger();
  result.stage = "validate-env";
  const env = validateServerEnv();
  logger.level = env.LOG_LEVEL;
  result.stage = "create-runtime-pool";
  runtime = createDatabase(env.DATABASE_URL, env.DATABASE_POOL_MAX, logger);
  result.stage = "check-runtime-database";
  await checkDatabase(runtime);
  if (env.AUTH_PROVIDER === "better-auth") {
    result.stage = "create-identity-pool";
    identity = createDatabase(env.AUTH_DATABASE_URL!, env.DATABASE_POOL_MAX, logger);
    result.stage = "check-identity-database";
    await checkIdentityDatabase(identity);
  }
  if (env.BILLING_ENABLED) {
    result.stage = "create-payment-pool";
    payment = createDatabase(env.BILLING_DATABASE_URL!, 3, logger);
    result.stage = "check-payment-database";
    await checkPaymentsDatabase(payment);
    result.stage = "check-billing-provider";
    await createPaddleAdapter(env).checkCatalog();
  }
  result.stage = "create-authentication";
  const authIntegration = identity
    ? createAuthentication(env, identity, createMailer(env, logger), logger)
    : undefined;
  result.stage = "create-inference-client";
  const inferenceClient = env.INFERENCE_INTERNAL_URL && env.INFERENCE_SERVICE_TOKEN
    ? createInferenceClient({ internalUrl: env.INFERENCE_INTERNAL_URL, serviceToken: env.INFERENCE_SERVICE_TOKEN, timeoutMs: env.INFERENCE_TIMEOUT_MS })
    : undefined;
  result.stage = "create-http-app";
  const app = createApp({ env, database: runtime, logger, authIntegration, inferenceClient });
  result.stage = "bind-listener";
  server = await listen(app, env.PORT, env.HOST);
  result.ok = true;
  result.stage = "complete";
} catch (error) {
  result.errorName = error instanceof Error ? error.name : "UnknownError";
  const code = error && typeof error === "object" && "code" in error ? (error as { code?: unknown }).code : undefined;
  result.errorCode = typeof code === "string" || typeof code === "number" ? String(code) : undefined;
} finally {
  if (server) await shutdown(server, async () => {});
  await Promise.all([runtime?.close(), identity?.close(), payment?.close()]);
}
console.log(JSON.stringify(result));
