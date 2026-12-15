import { loadEnvFile } from "node:process";
import { existsSync } from "node:fs";
import { createApp } from "./app.js";
import { validateServerEnv } from "./config/env.js";
import { checkDatabase, createDatabase } from "./database/client.js";
import { createLogger } from "./shared/logger.js";
import { listen, shutdown } from "./shared/lifecycle.js";
import { createAuthentication } from "./modules/auth/better-auth.js";
import { createMailer } from "./integrations/mail.js";
import { checkIdentityDatabase } from "./database/identity-health.js";
import { createPaddleAdapter } from "./modules/subscriptions/provider.js";
import { checkPaymentsDatabase,runSandboxCycle,reconcileSandbox } from "./modules/subscriptions/sandbox.js";
import { createInferenceClient } from "./integrations/inference.js";

// npm workspace scripts run from apps/api. Environment always overrides local file.
if (existsSync(".env.local")) loadEnvFile(".env.local");
const logger = createLogger();
try {
  const env = validateServerEnv();
  logger.level = env.LOG_LEVEL;
  const database = createDatabase(env.DATABASE_URL, env.DATABASE_POOL_MAX, logger);
  const identityDatabase =
    env.AUTH_PROVIDER === "better-auth"
      ? createDatabase(env.AUTH_DATABASE_URL!, env.DATABASE_POOL_MAX, logger)
      : undefined;
  const closeDatabases = async () => {
    clearInterval(billingTimer);
    await billingRun;
    await Promise.all([database.close(), identityDatabase?.close(),paymentDatabase?.close()]);
  };
  const paymentDatabase=env.BILLING_ENABLED?createDatabase(env.BILLING_DATABASE_URL!,3,logger):undefined;
  const sandboxIntegration=paymentDatabase?{database:paymentDatabase,adapter:createPaddleAdapter(env)}:undefined;
  let billingTimer:ReturnType<typeof setInterval>|undefined;
  let billingRun:Promise<void>|undefined;
  let ticks=0;
  try {
    await checkDatabase(database);
    if (identityDatabase) await checkIdentityDatabase(identityDatabase);
    if(paymentDatabase)await checkPaymentsDatabase(paymentDatabase);
    if(sandboxIntegration)await sandboxIntegration.adapter.checkCatalog();
    const authIntegration = identityDatabase
      ? createAuthentication(env, identityDatabase, createMailer(env, logger), logger)
      : undefined;
    const inferenceClient = env.INFERENCE_INTERNAL_URL && env.INFERENCE_SERVICE_TOKEN
      ? createInferenceClient({
          internalUrl: env.INFERENCE_INTERNAL_URL,
          serviceToken: env.INFERENCE_SERVICE_TOKEN,
          timeoutMs: env.INFERENCE_TIMEOUT_MS,
        })
      : undefined;
    const server = await listen(
      createApp({ env, database, logger, authIntegration,sandboxIntegration, inferenceClient }),
      env.PORT,
      env.HOST,
    );
    logger.info({ port: env.PORT, authentication: env.AUTH_PROVIDER }, "API listening");
    if(sandboxIntegration)billingTimer=setInterval(()=>{
      if(billingRun)return;
      billingRun=(async()=>{await runSandboxCycle(sandboxIntegration);if(ticks++%60===0)await reconcileSandbox(sandboxIntegration);})().catch(()=>logger.error({code:'SANDBOX_WORKER_FAILED'},'Sandbox billing work deferred')).finally(()=>{billingRun=undefined;});
    },15000);
    let stopping = false;
    for (const signal of ["SIGINT", "SIGTERM"] as const)
      process.once(signal, () => {
        if (stopping) return;
        stopping = true;
        void shutdown(server, closeDatabases).then(
          () => {
            logger.info("API stopped");
          },
          () => {
            logger.error({ code: "SHUTDOWN_FAILED" }, "API shutdown failed");
            process.exitCode = 1;
          },
        );
      });
  } catch {
    await closeDatabases();
    throw new Error("Database readiness or listener startup failed");
  }
} catch {
  logger.fatal(
    { code: "STARTUP_FAILED" },
    "API startup failed; check configuration, database role and migrations",
  );
  process.exitCode = 1;
}
