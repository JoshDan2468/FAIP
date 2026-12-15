import { createSessionPolicy } from "./session-policy.js";
import { verifyPassword } from "better-auth/crypto";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { fromNodeHeaders } from "better-auth/node";
import { APIError, createAuthMiddleware, getSessionFromCtx } from "better-auth/api";
import { twoFactor } from "better-auth/plugins";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import {
  currentUserSchema,
  professionalProfileSchema,
  type AuthenticatedIdentity,
  type registrationInputSchema,
  type professionalProfileInputSchema,
} from "@faip/contracts";
import type { Logger } from "pino";
import type { ServerEnv } from "../../config/env.js";
import type { Database } from "../../database/client.js";
import {
  users,
  authSessions,
  authAccounts,
  authVerifications,
  authRateLimits,
  authTwoFactors,
} from "../../database/schema.js";
import type { Mailer } from "../../integrations/mail.js";
import type { AuthenticationService, UserDisplayNameResolver } from "./service.js";
import { checkIdentityDatabase } from "../../database/identity-health.js";
import { ApiError } from "../../shared/errors.js";

import { createEmailVerification } from "./email-verification.js";

const signup = z
  .object({
    name: z.string().trim().min(1).max(200),
    email: z.string().email().max(320),
    password: z.string().min(12).max(128),
    persona: z.enum(["individual-engineer", "researcher", "organisation"]).optional(),
    onboardingKind: z.enum(["individual", "new-company", "existing-project"]).optional(),
    callbackURL: z.string().optional(),
    privacyAccepted: z.literal(true),
  })
  .strict();
export function createAuthentication(
  env: ServerEnv,
  database: Database,
  mailer: Mailer,
  logger: Logger,
) {
  if (!env.AUTH_BASE_URL || !env.BETTER_AUTH_SECRET)
    throw new Error("Authentication configuration missing");
  const emailVerification = createEmailVerification(
    database,
    mailer,
    logger,
    env.BETTER_AUTH_SECRET,
  );
  const sessionPolicy = createSessionPolicy(database);
  const auth = betterAuth({
    appName: "FAIP",
    telemetry: { enabled: false },
    baseURL: env.AUTH_BASE_URL,
    basePath: "/api/auth",
    secret: env.BETTER_AUTH_SECRET,
    plugins: [
      twoFactor({
        issuer: "FAIP",
        twoFactorCookieMaxAge: 300,
        trustDeviceMaxAge: 0,
        skipVerificationOnEnable: false,
        backupCodeOptions: { storeBackupCodes: "encrypted" },
      }),
    ],
    database: drizzleAdapter(database.db, {
      provider: "pg",
      schema: {
        user: users,
        session: authSessions,
        account: authAccounts,
        verification: authVerifications,
        rateLimit: authRateLimits,
        twoFactor: authTwoFactors,
      },
      transaction: true,
    }),
    user: {
      fields: { name: "displayName" },
      additionalFields: {
        persona: {
          type: ["individual-engineer", "researcher", "organisation"],
          required: false,
          defaultValue: "individual-engineer",
          input: true,
        },
        discipline: { type: "string", required: false, defaultValue: "", input: false },
        jobTitle: { type: "string", required: false, defaultValue: "", input: false },
        companyName: { type: "string", required: false, defaultValue: "", input: false },
        onboardingKind: {
          type: "string",
          required: false,
          defaultValue: "individual",
          input: true,
        },
        onboardingProjectName: { type: "string", required: false, defaultValue: "", input: false },
        onboardingProjectId: { type: "string", required: false, input: false },
        onboardingRequired: { type: "boolean", required: false, defaultValue: true, input: false },
      },
    },
    emailAndPassword: {
      enabled: true,
      autoSignIn: false,
      requireEmailVerification: true,
      minPasswordLength: 12,
      maxPasswordLength: 128,
      password: {
        async verify(input) {
          const matches = await verifyPassword(input);
          if (!matches)
            logger.info({ code: "AUTH_PASSWORD_MISMATCH" }, "Credential comparison denied");
          return matches;
        },
      },
      resetPasswordTokenExpiresIn: 3600,
      revokeSessionsOnPasswordReset: true,
      async sendResetPassword({ user, url }) {
        try {
          await mailer.send({ to: user.email, kind: "reset", url });
        } catch {
          logger.warn(
            { code: "PASSWORD_RESET_SEND_FAILED" },
            "Password recovery email could not be sent",
          );
        }
      },
    },
    emailVerification: {
      sendOnSignUp: false,
      sendOnSignIn: false,
      expiresIn: 3600,
      autoSignInAfterVerification: false,
    },
    session: {
      expiresIn: 60 * 60 * 12,
      disableSessionRefresh: true,
      freshAge: 300,
      cookieCache: { enabled: false },
    },
    verification: { storeIdentifier: "hashed" },
    trustedOrigins: [env.FRONTEND_ORIGIN],
    advanced: {
      database: { generateId: false },
      useSecureCookies: env.AUTH_BASE_URL.startsWith("https://"),
      defaultCookieAttributes: { httpOnly: true, sameSite: "lax", path: "/" },
      ipAddress: { ipAddressHeaders: ["x-faip-client-ip"] },
    },
    rateLimit: {
      enabled: true,
      storage: "database",
      window: 60,
      max: 100,
      customRules: {
        "/sign-in/email": { window: 60, max: 10 },
        "/sign-up/email": { window: 60, max: 5 },
        "/request-password-reset": { window: 60, max: 5 },
        "/send-verification-email": { window: 60, max: 5 },
        "/two-factor/*": { window: 60, max: 10 },
      },
    },
    logger: { disabled: true }, // Library errors may contain queries/tokens; only safe event codes below.
    databaseHooks: {
      session: {
        create: {
          async before(session) {
            const result = await database.pool.query(
              "SELECT status,email_verified FROM users WHERE id=$1",
              [session.userId],
            );
            if (result.rows[0]?.status !== "active" || !result.rows[0]?.email_verified) {
              logger.info(
                { code: "AUTH_SESSION_IDENTITY_DENIED" },
                "Identity ineligible for session creation",
              );
              throw new APIError("UNAUTHORIZED", {
                message: "Invalid email or password",
                code: "INVALID_EMAIL_OR_PASSWORD",
              });
            }
            return { data: session };
          },
        },
      },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path === "/sign-up/email" && !signup.safeParse(ctx.body).success)
          throw new APIError("BAD_REQUEST", {
            message: "Invalid registration details",
            code: "INVALID_REGISTRATION",
          });
        if (ctx.path.startsWith("/two-factor/")) {
          const schema =
            ctx.path === "/two-factor/enable"
              ? z
                  .object({
                    password: z.string().min(1).max(128),
                    method: z.literal("totp").optional(),
                  })
                  .strict()
              : ["/two-factor/disable", "/two-factor/generate-backup-codes"].includes(ctx.path)
                ? z.object({ password: z.string().min(1).max(128) }).strict()
                : z
                    .object({
                      code: ctx.path.endsWith("verify-totp")
                        ? z.string().regex(/^\d{6}$/)
                        : z.string().min(1).max(64),
                    })
                    .strict();
          if (!schema.safeParse(ctx.body).success)
            throw new APIError("BAD_REQUEST", {
              message: "Invalid MFA request",
              code: "INVALID_MFA_REQUEST",
            });
          const current = await getSessionFromCtx(ctx);
          if (current) {
            if (!(await sessionPolicy.status(current.session.id)))
              throw new APIError("UNAUTHORIZED", {
                message: "Sign in again",
                code: "SESSION_EXPIRED",
              });
            const account = await database.pool.query(
              "SELECT status,email_verified FROM users WHERE id=$1",
              [current.user.id],
            );
            if (account.rows[0]?.status !== "active" || !account.rows[0]?.email_verified)
              throw new APIError("UNAUTHORIZED", {
                message: "Account unavailable",
                code: "ACCOUNT_UNAVAILABLE",
              });
          }
          if (
            [
              "/two-factor/enable",
              "/two-factor/disable",
              "/two-factor/generate-backup-codes",
            ].includes(ctx.path)
          ) {
            const age = current ? Date.now() - current.session.createdAt.getTime() : Infinity;
            if (!current || !Number.isFinite(age) || age < 0 || age > 300000)
              throw new APIError("FORBIDDEN", {
                message: "A fresh sign-in is required",
                code: "REAUTHENTICATION_REQUIRED",
              });
            if (ctx.path !== "/two-factor/enable") {
              const evidence = await database.pool.query(
                "SELECT 1 FROM auth_mfa_sessions p JOIN users u ON u.id=p.user_id WHERE p.session_id=$1 AND p.user_id=$2 AND u.two_factor_enabled AND p.verified_at<=now() AND p.verified_at>=now()-interval '5 minutes'",
                [current.session.id, current.user.id],
              );
              if (!evidence.rowCount)
                throw new APIError("FORBIDDEN", {
                  message: "Verify your second factor first",
                  code: "MFA_REQUIRED",
                });
            }
          }
        }
      }),
      after: createAuthMiddleware(async (ctx) => {
        const actions: Record<string, string> = {
          "/sign-up/email": "auth.registration",
          "/sign-in/email": "auth.login",
          "/sign-out": "auth.logout",
          "/request-password-reset": "auth.reset_requested",
          "/reset-password": "auth.reset_completed",
          "/verify-email": "auth.email_verified",
          "/two-factor/enable": "auth.mfa_enrolment_started",
          "/two-factor/verify-totp": "auth.mfa_verified",
          "/two-factor/verify-backup-code": "auth.mfa_recovered",
          "/two-factor/disable": "auth.mfa_revoked",
          "/two-factor/generate-backup-codes": "auth.mfa_codes_rotated",
        };
        const challenge = ctx.context.returned as { twoFactorRedirect?: boolean } | null;
        const action =
          ctx.path === "/sign-in/email" && challenge?.twoFactorRedirect === true
            ? "auth.mfa_challenge"
            : actions[ctx.path];
        if (!action) return;
        const failed = ctx.context.returned instanceof APIError;
        if (
          !failed &&
          ["/two-factor/verify-totp", "/two-factor/verify-backup-code"].includes(ctx.path)
        ) {
          const returned = ctx.context.returned as { user?: { id?: string } } | null;
          const current = ctx.context.newSession ?? ctx.context.session;
          if (!current || returned?.user?.id !== current.user.id)
            throw new APIError("INTERNAL_SERVER_ERROR", {
              message: "Unable to establish verified session",
              code: "MFA_SESSION_UNAVAILABLE",
            });
          const client = await database.pool.connect();
          let broken = false;
          try {
            await client.query("BEGIN");
            const proof = await client.query(
              "INSERT INTO auth_mfa_sessions(session_id,user_id,method) SELECT s.id,s.user_id,$3 FROM auth_sessions s JOIN users u ON u.id=s.user_id JOIN auth_two_factors t ON t.user_id=u.id WHERE s.id=$1 AND s.user_id=$2 AND s.expires_at>now() AND u.status='active' AND u.email_verified AND u.two_factor_enabled AND t.verified ON CONFLICT(session_id) DO UPDATE SET verified_at=now(),method=excluded.method RETURNING session_id",
              [
                current.session.id,
                current.user.id,
                ctx.path.endsWith("verify-totp") ? "totp" : "recovery",
              ],
            );
            if (!proof.rowCount) throw new Error("MFA proof rejected");
            // Enrolment/recovery never elevates an older password-only session.
            await client.query("DELETE FROM auth_sessions WHERE user_id=$1 AND id<>$2", [
              current.user.id,
              current.session.id,
            ]);
            await client.query(
              "INSERT INTO audit_events(scope,actor_user_id,action,target_type,metadata) VALUES('platform',$1,$2,'identity','{\"outcome\":\"success\"}')",
              [current.user.id, action],
            );
            await client.query("COMMIT");
          } catch {
            try {
              await client.query("ROLLBACK");
            } catch {
              broken = true;
            }
            throw new APIError("INTERNAL_SERVER_ERROR", {
              message: "Unable to establish verified session",
              code: "MFA_SESSION_UNAVAILABLE",
            });
          } finally {
            client.release(broken);
          }
          return;
        }
        if (!failed && ctx.path === "/two-factor/disable") {
          const current = ctx.context.newSession ?? ctx.context.session;
          if (current)
            await database.pool.query("DELETE FROM auth_sessions WHERE user_id=$1", [
              current.user.id,
            ]);
        }
        logger.info(
          { code: action, outcome: failed ? "denied" : "success" },
          "authentication event",
        );
        await database.pool.query(
          "INSERT INTO audit_events(scope,action,actor_user_id,target_type,metadata) VALUES('platform',$1,$2,'identity',$3)",
          [
            action,
            (ctx.context.newSession ?? ctx.context.session)?.user.id ?? null,
            JSON.stringify({ outcome: failed ? "denied" : "success" }),
          ],
        );
      }),
    },
  });
  const authentication: AuthenticationService = {
    async resolveIdentity(request) {
      const session = await auth.api.getSession({ headers: fromNodeHeaders(request.headers) });
      if (!session) return null;
      const policy = await sessionPolicy.status(session.session.id);
      if (!policy) return null;
      const user = await database.pool.query(
        "SELECT status,email_verified,two_factor_enabled FROM users WHERE id=$1",
        [session.user.id],
      );
      if (user.rows[0]?.status !== "active" || !user.rows[0]?.email_verified) return null;
      const proof = await database.pool.query(
        "SELECT verified_at FROM auth_mfa_sessions WHERE session_id=$1 AND user_id=$2",
        [session.session.id, session.user.id],
      );
      return {
        userId: session.user.id,
        sessionId: session.session.id,
        expiresAt: policy.expiresAt,
        authenticatedAt: session.session.createdAt.toISOString(),
        mfaEnabled: user.rows[0].two_factor_enabled === true,
        ...(proof.rows[0] && user.rows[0].two_factor_enabled
          ? { mfaVerifiedAt: new Date(proof.rows[0].verified_at).toISOString() }
          : {}),
      };
    },
  };
  const resolveDisplayNames: UserDisplayNameResolver = async (userIds) => {
    const ids = [...new Set(userIds)].slice(0, 200);
    if (ids.length === 0) return new Map();
    const rows = await database.db
      .select({ id: users.id, displayName: users.displayName })
      .from(users)
      .where(
        and(inArray(users.id, ids), eq(users.status, "active"), eq(users.emailVerified, true)),
      );
    return new Map(rows.map((row) => [row.id, row.displayName]));
  };
  async function saveRegistration(
    identity: AuthenticatedIdentity,
    input: z.infer<typeof registrationInputSchema>,
  ) {
    const client = await database.pool.connect();
    let broken = false;
    try {
      await client.query("BEGIN");
      const updated = await client.query(
        `UPDATE users SET discipline=$2,job_title=$3,company_name=$4,onboarding_kind=$5,
          onboarding_project_name=$6,onboarding_project_id=$7,onboarding_required=false,
          profile_completed_at=clock_timestamp(),profile_version=profile_version+1,updated_at=now()
         WHERE id=$1 AND onboarding_required=true AND status='active'
           AND email_verified=true AND email_verified_at IS NOT NULL
           AND length(btrim(country))>0 AND intended_use<>''
         RETURNING discipline,job_title,company_name,onboarding_kind,onboarding_project_name,onboarding_project_id,onboarding_required`,
        [
          identity.userId,
          input.discipline,
          input.jobTitle,
          input.companyName,
          input.onboardingKind,
          input.onboardingKind === "existing-project" ? "" : input.projectName,
          input.onboardingKind === "existing-project" ? input.projectId : null,
        ],
      );
      if (!updated.rowCount)
        throw new ApiError(
          409,
          "ONBOARDING_UNAVAILABLE",
          "Engineering profile has already been completed",
        );
      await client.query(
        "INSERT INTO audit_events(scope,action,actor_user_id,target_type,metadata) VALUES('platform','auth.onboarding_completed',$1,'identity',$2)",
        [identity.userId, JSON.stringify({ outcome: "success" })],
      );
      await client.query("COMMIT");
      const row = updated.rows[0];
      return currentUserSchema.shape.registration.parse({
        discipline: row.discipline,
        jobTitle: row.job_title,
        companyName: row.company_name,
        onboardingKind: row.onboarding_kind,
        projectName: row.onboarding_project_name,
        projectId: row.onboarding_project_id,
        required: row.onboarding_required,
      });
    } catch (error) {
      try {
        await client.query("ROLLBACK");
      } catch {
        broken = true;
      }
      throw error;
    } finally {
      client.release(broken);
    }
  }
  function profileDto(row: Record<string, unknown>) {
    return professionalProfileSchema.parse({
      fullName: row["display_name"],
      jobTitle: row["job_title"],
      discipline: row["discipline"],
      country: row["country"],
      experienceRange: row["experience_range"],
      intendedUse: row["intended_use"],
      companyName: row["company_name"],
      professionalMembership: row["professional_membership"],
      version: row["profile_version"],
      required: !row["profile_completed_at"],
      completedAt: row["profile_completed_at"]
        ? new Date(String(row["profile_completed_at"])).toISOString()
        : null,
    });
  }
  async function readProfile(identity: AuthenticatedIdentity) {
    const result = await database.pool.query(
      `SELECT display_name,job_title,discipline,country,experience_range,intended_use,
        company_name,professional_membership,profile_version,onboarding_required,profile_completed_at
       FROM users WHERE id=$1 AND status='active' AND email_verified=true AND email_verified_at IS NOT NULL`,
      [identity.userId],
    );
    if (!result.rowCount) throw new ApiError(403, "ACCOUNT_UNAVAILABLE", "Account unavailable");
    return profileDto(result.rows[0]);
  }
  async function saveProfile(
    identity: AuthenticatedIdentity,
    input: z.infer<typeof professionalProfileInputSchema>,
  ) {
    const client = await database.pool.connect();
    let broken = false;
    try {
      await client.query("BEGIN");
      const result = await client.query(
        `UPDATE users SET display_name=$2,job_title=$3,discipline=$4,country=$5,
          experience_range=$6,intended_use=$7,company_name=$8,professional_membership=$9,
          profile_version=profile_version+1,updated_at=now()
         WHERE id=$1 AND profile_version=$10 AND status='active' AND email_verified=true
           AND email_verified_at IS NOT NULL
         RETURNING display_name,job_title,discipline,country,experience_range,intended_use,
          company_name,professional_membership,profile_version,onboarding_required,profile_completed_at`,
        [
          identity.userId,
          input.fullName,
          input.jobTitle,
          input.discipline,
          input.country,
          input.experienceRange,
          input.intendedUse,
          input.companyName,
          input.professionalMembership,
          input.expectedVersion,
        ],
      );
      if (!result.rowCount)
        throw new ApiError(409, "STALE_PROFILE", "Profile changed; reload before saving");
      await client.query(
        "INSERT INTO audit_events(scope,action,actor_user_id,target_type,metadata) VALUES('platform','auth.profile_saved',$1,'identity',$2)",
        [identity.userId, JSON.stringify({ outcome: "success" })],
      );
      await client.query("COMMIT");
      return profileDto(result.rows[0]);
    } catch (error) {
      try {
        await client.query("ROLLBACK");
      } catch {
        broken = true;
      }
      throw error;
    } finally {
      client.release(broken);
    }
  }
  async function completeProfile(identity: AuthenticatedIdentity) {
    const client = await database.pool.connect();
    let broken = false;
    try {
      await client.query("BEGIN");
      const result = await client.query(
        `UPDATE users SET onboarding_required=false,profile_completed_at=clock_timestamp(),
          profile_version=profile_version+1,updated_at=now()
         WHERE id=$1 AND profile_completed_at IS NULL AND status='active' AND email_verified=true
           AND email_verified_at IS NOT NULL AND length(btrim(display_name))>0
           AND length(btrim(job_title))>0 AND length(btrim(discipline))>0
           AND length(btrim(country))>0 AND intended_use<>''
         RETURNING display_name,job_title,discipline,country,experience_range,intended_use,
          company_name,professional_membership,profile_version,onboarding_required,profile_completed_at`,
        [identity.userId],
      );
      if (!result.rowCount) {
        const existing = await client.query(
          `SELECT display_name,job_title,discipline,country,experience_range,intended_use,
            company_name,professional_membership,profile_version,onboarding_required,profile_completed_at
           FROM users WHERE id=$1 AND status='active' AND email_verified=true AND email_verified_at IS NOT NULL`,
          [identity.userId],
        );
        if (existing.rows[0]?.profile_completed_at != null) {
          await client.query("COMMIT");
          return profileDto(existing.rows[0]);
        }
        throw new ApiError(
          422,
          "PROFILE_INCOMPLETE",
          "Complete the required professional profile fields",
        );
      }
      await client.query(
        "INSERT INTO audit_events(scope,action,actor_user_id,target_type,metadata) VALUES('platform','auth.profile_completed',$1,'identity',$2)",
        [identity.userId, JSON.stringify({ outcome: "success" })],
      );
      await client.query("COMMIT");
      return profileDto(result.rows[0]);
    } catch (error) {
      try {
        await client.query("ROLLBACK");
      } catch {
        broken = true;
      }
      throw error;
    } finally {
      client.release(broken);
    }
  }
  // Minimum setup is deliberately separate from professional enrichment. Never mark
  // an empty professional profile complete or grant a membership here.
  async function completeAccountSetup(identity: AuthenticatedIdentity) {
    if (identity.mfaEnabled && !identity.mfaVerifiedAt)
      throw new ApiError(403, "MFA_REQUIRED", "Verify your second factor first");
    const result = await database.pool.query(
      `UPDATE users SET onboarding_required=false,updated_at=CASE WHEN onboarding_required THEN now() ELSE updated_at END
       WHERE id=$1 AND status='active' AND email_verified=true AND email_verified_at IS NOT NULL
         AND length(btrim(display_name))>0 RETURNING onboarding_kind,persona`,
      [identity.userId],
    );
    if (!result.rowCount)
      throw new ApiError(403, "ACCOUNT_UNAVAILABLE", "An active verified account is required");
    const row = result.rows[0];
    return row.onboarding_kind === "existing-project"
      ? ("invitation" as const)
      : row.onboarding_kind === "new-company" || row.persona === "organisation"
        ? ("company" as const)
        : ("individual" as const);
  }
  return {
    auth,
    emailVerification,
    async isCreatedRegistration(email: string, userId: string) {
      const result = await database.pool.query<{ id: string }>(
        "SELECT id FROM users WHERE email=$1",
        [email.trim().toLowerCase()],
      );
      return result.rows[0]?.id === userId;
    },
    sessionPolicy,
    authentication,
    resolveDisplayNames,
    saveRegistration,
    readProfile,
    saveProfile,
    completeProfile,
    completeAccountSetup,
    checkReady: () => checkIdentityDatabase(database),
  };
}
export type AuthIntegration = ReturnType<typeof createAuthentication>;
