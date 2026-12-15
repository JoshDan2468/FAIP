import express, { Router } from "express";
import { z } from "zod";
import { fromNodeHeaders } from "better-auth/node";
import type { Logger } from "pino";
import type { AppOptions } from "../config/application.js";
import { ApiError } from "../shared/errors.js";

const verificationRequestMessage =
  "Verification request received. Check your inbox; if no code arrives, try again later.";

// Mount before the JSON parser: Better Auth requires the bounded raw body.
export function authRoutes(options: AppOptions, logger: Logger) {
  const router = Router();
  if (options.authIntegration) {
    // Compact mail link; the signed Better Auth token is unchanged and remains
    // in the query string so request logs never include it.
    router.get("/api/v", (req, res, next) => {
      const token = req.query.t;
      if (
        typeof token !== "string" ||
        token.length > 4096 ||
        !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)
      )
        return next(new ApiError(400, "INVALID_VERIFICATION_LINK", "Invalid verification link"));
      const destination = new URL("/api/auth/verify-email", options.env.AUTH_BASE_URL);
      destination.searchParams.set("token", token);
      destination.searchParams.set("callbackURL", `${options.env.FRONTEND_ORIGIN}/verify-email`);
      res.setHeader("Referrer-Policy", "no-referrer");
      return res.redirect(302, destination.toString());
    });
    // Better Auth must see the raw stream before express.json(). Expose only
    // the identity endpoints in scope; disable account/profile mutation APIs.
    const allowed = new Set([
      "/sign-up/email",
      "/sign-in/email",
      "/sign-out",
      "/verify-email",
      "/send-verification-email",
      "/verify-email-code",
      "/request-password-reset",
      "/reset-password",
      "/two-factor/enable",
      "/two-factor/verify-totp",
      "/two-factor/verify-backup-code",
      "/two-factor/generate-backup-codes",
      "/two-factor/disable",
    ]);
    router.all(
      "/api/auth/*splat",
      express.raw({ type: "application/json", limit: "32kb" }),
      async (req, res, next) => {
        const path = req.path.slice("/api/auth".length);
        const resetCallback = /^\/reset-password\/[A-Za-z0-9_-]{1,256}$/.test(path);
        if (!allowed.has(path) && !resetCallback)
          return next(new ApiError(404, "NOT_FOUND", "Route not found"));
        if (
          req.method !== "POST" &&
          !(req.method === "GET" && (path === "/verify-email" || resetCallback))
        )
          return next(new ApiError(405, "METHOD_NOT_ALLOWED", "Method not allowed"));
        if (req.method === "POST" && req.headers.origin !== options.env.FRONTEND_ORIGIN)
          return next(new ApiError(403, "ORIGIN_REQUIRED", "A trusted origin is required"));
        if (req.method === "POST" && !req.is("application/json"))
          return next(new ApiError(415, "JSON_REQUIRED", "JSON content required"));
        req.headers["x-faip-client-ip"] = req.socket.remoteAddress ?? "127.0.0.1";
        if (path === "/send-verification-email" || path === "/verify-email-code") {
          res.setHeader("Cache-Control", "no-store");
          const resend = path === "/send-verification-email";
          const verification = options.authIntegration!.emailVerification;
          if (
            !(await verification.allowRequest(
              req.headers["x-faip-client-ip"],
              resend ? "resend" : "verify",
            ))
          )
            throw new ApiError(429, "TOO_MANY_REQUESTS", "Try again in a minute");
          let body: unknown;
          try {
            body = JSON.parse(req.body.toString());
          } catch {
            throw new ApiError(400, "INVALID_REQUEST", "Invalid request");
          }
          const input = z
            .object({
              email: z
                .string()
                .trim()
                .email()
                .max(320)
                .transform((email) => email.toLowerCase()),
              code: resend ? z.undefined().optional() : z.string().regex(/^\d{6}$/),
            })
            .safeParse(body);
          if (!input.success)
            throw new ApiError(400, "INVALID_REQUEST", "Invalid verification details");
          const outcome = await verification.process(input.data.email, input.data.code);
          if (resend) return res.json({ status: true, message: verificationRequestMessage });
          if (outcome === "expired")
            throw new ApiError(400, "EMAIL_CODE_EXPIRED", "Verification code expired");
          if (outcome === "attempts")
            throw new ApiError(400, "EMAIL_CODE_ATTEMPTS", "Verification attempts exhausted");
          if (outcome !== "verified")
            throw new ApiError(400, "EMAIL_CODE_INVALID", "Verification code was not accepted");
          return res.json({ status: true });
        }
        // Supported Web Request handler; construct it from bounded raw bytes so
        // chunked bodies have the same size limit as Content-Length requests.
        let response: Response;
        try {
          response = await options.authIntegration!.auth.handler(
            new Request(`${options.env.AUTH_BASE_URL}${req.originalUrl}`, {
              method: req.method,
              headers: fromNodeHeaders(req.headers),
              body: req.method === "POST" ? req.body : undefined,
            }),
          );
        } catch {
          throw new ApiError(503, "AUTH_UNAVAILABLE", "Authentication service unavailable");
        }
        response.headers.forEach((value, key) => {
          if (key !== "set-cookie") res.setHeader(key, value);
        });
        const cookies = response.headers.getSetCookie();
        if (cookies.length) res.setHeader("set-cookie", cookies);
        // Callback redirects can carry a JSON content-type with no JSON body.
        if (response.status >= 300 && response.status < 400)
          return res.status(response.status).end();
        if (response.headers.get("content-type")?.includes("application/json")) {
          const data = await response.json();
          // Browser JavaScript needs no session token; the HttpOnly cookie is authoritative.
          if (data && typeof data === "object") delete data.token;
          if (path === "/sign-up/email" && response.ok) {
            res.setHeader("Cache-Control", "no-store");
            const { email } = JSON.parse(req.body.toString()) as { email: string };
            const userId =
              data && typeof data === "object" && typeof data.user?.id === "string"
                ? data.user.id
                : null;
            if (!userId)
              throw new ApiError(503, "AUTH_UNAVAILABLE", "Authentication service unavailable");
            let created: boolean;
            try {
              created = await options.authIntegration!.isCreatedRegistration(email, userId);
            } catch {
              throw new ApiError(503, "AUTH_UNAVAILABLE", "Authentication service unavailable");
            }
            if (!created)
              return res.status(409).json({
                error: {
                  code: "EMAIL_ALREADY_REGISTERED",
                  message: "An account with this email already exists.",
                },
              });
            try {
              await options.authIntegration!.emailVerification.process(email.toLowerCase());
            } catch {
              logger.warn(
                { code: "EMAIL_CODE_ISSUANCE_FAILED" },
                "Verification code could not be issued",
              );
            }
            return res.status(200).json({
              status: true,
              message:
                "Registration request received. Check your inbox for a verification code. If none arrives, request a new code.",
            });
          }
          if (response.status >= 500)
            return res
              .status(503)
              .json({ code: "AUTH_UNAVAILABLE", message: "Authentication service unavailable" });
          return res.status(response.status).json(data);
        }
        res.status(response.status).send(Buffer.from(await response.arrayBuffer()));
      },
    );
  }
  return router;
}
