import type { ErrorRequestHandler } from "express";
import type { Logger } from "pino";
import { ApiError } from "../shared/errors.js";
export function errorHandler(logger: Logger): ErrorRequestHandler {
  return (error: unknown, _req, res, _next) => {
    const bodyError = error as { type?: string } | null;
    let cause: unknown = error;
    let databaseCode: string | undefined;
    for (let depth = 0; depth < 4 && cause && typeof cause === "object"; depth++) {
      const value = cause as { code?: unknown; cause?: unknown };
      if (typeof value.code === "string") databaseCode = value.code;
      cause = value.cause;
    }
    const known =
      error instanceof ApiError
        ? error
        : bodyError?.type === "entity.parse.failed"
          ? new ApiError(400, "INVALID_JSON", "Invalid JSON body")
          : bodyError?.type === "entity.too.large"
            ? new ApiError(413, "BODY_TOO_LARGE", "Request body too large")
            : databaseCode === "P0002"
              ? new ApiError(
                  404,
                  "RESOURCE_NOT_FOUND",
                  "Invitation or workspace resource unavailable",
                )
              : ["P0003", "23505", "40001", "40P01"].includes(databaseCode ?? "")
                ? new ApiError(
                    409,
                    "ACTION_CONFLICT",
                    "The resource changed or the action conflicts with an existing record; reload and try again",
                  )
                : databaseCode === "23514"
                  ? new ApiError(422, "INVALID_INPUT", "The submitted values violate a data constraint")
                : databaseCode === "42501"
                  ? new ApiError(403, "PERMISSION_DENIED", "Workspace permission required")
                  : new ApiError(500, "INTERNAL_ERROR", "An unexpected error occurred");
    logger[known.status >= 500 ? "error" : "warn"](
      { requestId: res.locals.requestId, code: known.code, status: known.status },
      "request failed",
    );
    res.status(known.status).json({
      error: { code: known.code, message: known.message, requestId: res.locals.requestId },
    });
  };
}
