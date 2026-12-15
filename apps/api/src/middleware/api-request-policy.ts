import type { RequestHandler } from "express";
import type { ServerEnv } from "../config/env.js";
import { ApiError } from "../shared/errors.js";

export function apiRequestPolicy(env: ServerEnv): RequestHandler {
  return (req, _res, next) => {
    if (!["GET", "HEAD", "OPTIONS"].includes(req.method)) {
      if (req.headers.origin !== env.FRONTEND_ORIGIN)
        return next(new ApiError(403, "ORIGIN_REQUIRED", "A trusted origin is required"));
      if (!req.is("application/json"))
        return next(new ApiError(415, "JSON_REQUIRED", "JSON content required"));
    }
    next();
  };
}
