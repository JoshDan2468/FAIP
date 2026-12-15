import { Router } from "express";
import type { Logger } from "pino";
import type { AppOptions } from "../config/application.js";
import { unconfiguredAuthentication } from "../modules/auth/service.js";
import { createMailer } from "../integrations/mail.js";
import { healthRoutes } from "./health.routes.js";
import { profileRoutes } from "./profile.routes.js";
import { identityRoutes } from "./identity.routes.js";
import { pendingInvitationRoutes } from "./invitations.routes.js";
import { engineeringRoutes } from "./engineering.routes.js";
import { organisationManagementRoutes } from "./organisations.routes.js";
import { subscriptionRoutes } from "./subscriptions.routes.js";
import { sandboxRoutes } from "./billing.routes.js";
import { administratorRoutes } from "./admin.routes.js";

export function apiRoutes(options: AppOptions, logger: Logger) {
  const api = Router();
  const authentication =
    options.authIntegration?.authentication ?? options.authentication ?? unconfiguredAuthentication;
  api.use(healthRoutes(options));
  api.use(profileRoutes(options, authentication));
  api.use(identityRoutes(options.database, authentication));
  api.use(
    pendingInvitationRoutes(
      options.database,
      authentication,
      options.mailer ?? createMailer(options.env, logger),
      options.env,
      options.authIntegration?.completeAccountSetup,
    ),
  );
  api.use(
    engineeringRoutes(
      options.database,
      authentication,
      options.engineeringActorDisplayNames ?? options.authIntegration?.resolveDisplayNames,
      options.assessmentExecution,
      options.restrictedAssessmentDemo,
    ),
  );
  api.use(
    organisationManagementRoutes(
      options.database,
      authentication,
      options.mailer ?? createMailer(options.env, logger),
      options.env.FRONTEND_ORIGIN,
    ),
  );
  api.use(
    subscriptionRoutes(
      options.database,
      authentication,
      options.env.BILLING_ENABLED && !!options.sandboxIntegration,
    ),
  );
  api.use(
    sandboxRoutes(
      options.database,
      authentication,
      options.env,
      options.env.BILLING_ENABLED ? options.sandboxIntegration : undefined,
    ),
  );
  api.use(
    administratorRoutes(options.database, authentication, {
      enabled: options.env.INFERENCE_DEMO_ENABLED && options.env.NODE_ENV !== "production",
      inference: options.inferenceClient,
    }),
  );
  return api;
}
