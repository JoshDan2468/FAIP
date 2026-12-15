import express from "express";
import cors from "cors";
import helmet from "helmet";
import type { AppOptions } from "./config/application.js";
import { requestContext } from "./middleware/request-context.js";
import { errorHandler } from "./middleware/errors.js";
import { apiRequestPolicy } from "./middleware/api-request-policy.js";
import { createLogger } from "./shared/logger.js";
import { ApiError } from "./shared/errors.js";
import { authRoutes } from "./routes/auth.routes.js";
import { sandboxWebhook } from "./routes/webhooks.routes.js";
import { apiRoutes } from "./routes/index.js";

export function createApp(options: AppOptions) {
  const logger = options.logger ?? createLogger(options.env.LOG_LEVEL);
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", false);
  app.use(requestContext(logger), helmet());
  app.use(sandboxWebhook(options.env.BILLING_ENABLED ? options.sandboxIntegration : undefined));
  app.use(
    cors({
      origin(origin, done) {
        if (origin && origin !== options.env.FRONTEND_ORIGIN)
          return done(new ApiError(403, "ORIGIN_DENIED", "Origin not allowed"));
        done(null, origin ? options.env.FRONTEND_ORIGIN : false);
      },
      credentials: true,
      methods: ["GET", "HEAD", "POST", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type"],
    }),
  );
  app.use(authRoutes(options, logger));
  app.use(express.json({ limit: "32kb", strict: true }));
  app.use("/api/v1", apiRequestPolicy(options.env), apiRoutes(options, logger));
  app.use((_req, _res, next) => next(new ApiError(404, "NOT_FOUND", "Route not found")));
  app.use(errorHandler(logger));
  return app;
}
