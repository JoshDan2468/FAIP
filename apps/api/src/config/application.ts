import type { Logger } from "pino";
import type { ServerEnv } from "./env.js";
import type { Database } from "../database/client.js";
import type { AuthenticationService, UserDisplayNameResolver } from "../modules/auth/service.js";
import type { AuthIntegration } from "../modules/auth/better-auth.js";
import type { Mailer } from "../integrations/mail.js";
import type { SandboxIntegration } from "../modules/subscriptions/sandbox.js";
import type { InferenceClient } from "../integrations/inference.js";
import type { createAssessmentExecutionEngine } from "../modules/assessments/execution.js";
import type { RestrictedAssessmentDemo } from "../modules/assessments/restricted-demo.js";

export interface AppOptions {
  env: ServerEnv;
  database: Database;
  logger?: Logger;
  authentication?: AuthenticationService;
  authIntegration?: AuthIntegration;
  engineeringActorDisplayNames?: UserDisplayNameResolver;
  mailer?: Mailer;
  sandboxIntegration?: SandboxIntegration;
  inferenceClient?: InferenceClient;
  assessmentExecution?: ReturnType<typeof createAssessmentExecutionEngine>;
  restrictedAssessmentDemo?: RestrictedAssessmentDemo;
}
