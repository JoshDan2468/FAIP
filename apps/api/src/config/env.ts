import { z } from "zod";

const integer = (fallback: string, max: number) =>
  z
    .string()
    .regex(/^\d+$/)
    .default(fallback)
    .transform(Number)
    .pipe(z.number().int().positive().max(max));
export const databaseUrlSchema = z
  .string()
  .url()
  .refine((value) => {
    try {
      const url = new URL(value);
      return (
        ["postgres:", "postgresql:"].includes(url.protocol) &&
        !!url.hostname &&
        url.pathname.length > 1
      );
    } catch {
      return false;
    }
  }, "Expected a PostgreSQL connection URL with a database name");
const originSchema = z
  .string()
  .url()
  .refine((value) => {
    try {
      const url = new URL(value);
      return ["http:", "https:"].includes(url.protocol) && url.origin === value;
    } catch {
      return false;
    }
  }, "Expected an exact HTTP origin without path or trailing slash");
export const serverEnvSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "staging", "production"]).default("development"),
    HOST: z.string().default("127.0.0.1"),
    PORT: integer("4000", 65535),
    FRONTEND_ORIGIN: originSchema.default("http://localhost:5173"),
    DATABASE_URL: databaseUrlSchema,
    DATABASE_POOL_MAX: integer("10", 100),
    LOG_LEVEL: z.enum(["silent", "fatal", "error", "warn", "info", "debug"]).default("info"),
    AUTH_PROVIDER: z.enum(["unconfigured", "better-auth"]).default("unconfigured"),
    AUTH_DATABASE_URL: databaseUrlSchema.optional(),
    AUTH_BASE_URL: originSchema.optional(),
    BETTER_AUTH_SECRET: z.string().min(32).optional(),
    SMTP_HOST: z.string().default("127.0.0.1"),
    SMTP_PORT: integer("1025", 65535),
    SMTP_SECURE: z
      .enum(["true", "false"])
      .default("false")
      .transform((value) => value === "true"),
    SMTP_USER: z.string().optional(),
    SMTP_PASSWORD: z.string().optional(),
    MAIL_FROM: z.string().email().default("no-reply@faip.example"),
    MAIL_FROM_NAME: z.string().trim().min(1).max(120).refine((value) =>
      [...value].every((character) => character.charCodeAt(0) >= 32 && character.charCodeAt(0) !== 127),
    ).default("FAIP"),
    INFERENCE_INTERNAL_URL: originSchema.optional(),
    INFERENCE_SERVICE_TOKEN: z.string().min(32).regex(/^\S+$/).optional(),
    INFERENCE_TIMEOUT_MS: integer("5000", 30000),
    INFERENCE_DEMO_ENABLED: z.enum(["true", "false"]).default("false").transform((value) => value === "true"),
    BILLING_ENABLED: z.enum(["true","false"]).default("false").transform(v=>v==="true"),
    PADDLE_ENVIRONMENT: z.literal("sandbox").default("sandbox"),
    PADDLE_API_URL: z.literal("https://sandbox-api.paddle.com").default("https://sandbox-api.paddle.com"),
    PADDLE_API_KEY: z.string().regex(/^pdl_sdbx_apikey_[A-Za-z0-9_]+$/).optional(),
    PADDLE_CLIENT_TOKEN: z.string().regex(/^test_[A-Za-z0-9_]+$/).optional(),
    PADDLE_MONTHLY_PRICE_ID: z.string().regex(/^pri_[a-z0-9]{26}$/).optional(),
    PADDLE_ANNUAL_PRICE_ID: z.string().regex(/^pri_[a-z0-9]{26}$/).optional(),
    PADDLE_WEBHOOK_SECRET: z.string().min(32).optional(),
    BILLING_DATABASE_URL: databaseUrlSchema.optional(),
  })
  .superRefine((env, ctx) => {
    if (!!env.SMTP_USER !== !!env.SMTP_PASSWORD)
      ctx.addIssue({ code: "custom", path: ["SMTP_USER"], message: "SMTP username and password must be configured together" });
    if(env.BILLING_ENABLED) {
      for(const key of ["PADDLE_API_KEY","PADDLE_CLIENT_TOKEN","PADDLE_MONTHLY_PRICE_ID","PADDLE_ANNUAL_PRICE_ID","PADDLE_WEBHOOK_SECRET","BILLING_DATABASE_URL"] as const)
        if(!env[key]) ctx.addIssue({code:"custom",path:[key],message:"Sandbox configuration required"});
      if(env.NODE_ENV==="production") ctx.addIssue({code:"custom",path:["BILLING_ENABLED"],message:"Production billing prohibited"});
      if(env.BILLING_DATABASE_URL===env.DATABASE_URL || env.BILLING_DATABASE_URL===env.AUTH_DATABASE_URL)
        ctx.addIssue({code:"custom",path:["BILLING_DATABASE_URL"],message:"Separate billing principal required"});
      if(env.PADDLE_MONTHLY_PRICE_ID===env.PADDLE_ANNUAL_PRICE_ID) ctx.addIssue({code:"custom",path:["PADDLE_MONTHLY_PRICE_ID"],message:"Distinct price mappings required"});
    }
    if (!!env.INFERENCE_INTERNAL_URL !== !!env.INFERENCE_SERVICE_TOKEN)
      ctx.addIssue({
        code: "custom",
        path: ["INFERENCE_INTERNAL_URL"],
        message: "Configure both inference URL and token",
      });
    if (env.INFERENCE_DEMO_ENABLED && env.NODE_ENV === "production")
      ctx.addIssue({ code: "custom", path: ["INFERENCE_DEMO_ENABLED"], message: "Internal model demonstration is disabled in production" });
    if (env.INFERENCE_DEMO_ENABLED && (!env.INFERENCE_INTERNAL_URL || !env.INFERENCE_SERVICE_TOKEN))
      ctx.addIssue({ code: "custom", path: ["INFERENCE_DEMO_ENABLED"], message: "Internal inference service configuration is required" });
    if (["production", "staging"].includes(env.NODE_ENV)) {
      if (env.AUTH_BASE_URL !== env.FRONTEND_ORIGIN)
        ctx.addIssue({
          code: "custom",
          path: ["AUTH_BASE_URL"],
          message: "Production requires one public HTTPS origin, provided by the frontend edge proxy",
        });
      if (!env.FRONTEND_ORIGIN.startsWith("https://"))
        ctx.addIssue({ code: "custom", path: ["FRONTEND_ORIGIN"], message: "HTTPS required" });
      if (env.AUTH_PROVIDER === "unconfigured")
        ctx.addIssue({
          code: "custom",
          path: ["AUTH_PROVIDER"],
          message: "Production authentication integration is not configured",
        });
      if (env.AUTH_BASE_URL && !env.AUTH_BASE_URL.startsWith("https://"))
        ctx.addIssue({ code: "custom", path: ["AUTH_BASE_URL"], message: "HTTPS required" });
      // With authenticated SMTP, createMailer requires STARTTLS whenever
      // implicit TLS is disabled. This supports Render Free's allowed 2525
      // SMTP port while still rejecting plaintext mail transport.
      if (env.MAIL_FROM.endsWith(".example"))
        ctx.addIssue({
          code: "custom",
          path: ["SMTP_HOST"],
          message: "A verified sender address is required",
        });
      if (!env.SMTP_USER || !env.SMTP_PASSWORD)
        ctx.addIssue({ code: "custom", path: ["SMTP_USER"], message: "Authenticated SMTP delivery required" });
    }
    if (env.AUTH_PROVIDER === "better-auth") {
      for (const key of ["AUTH_DATABASE_URL", "AUTH_BASE_URL", "BETTER_AUTH_SECRET"] as const)
        if (!env[key])
          ctx.addIssue({ code: "custom", path: [key], message: "Required for authentication" });
      if (env.AUTH_DATABASE_URL === env.DATABASE_URL)
        ctx.addIssue({
          code: "custom",
          path: ["AUTH_DATABASE_URL"],
          message: "Separate identity database login required",
        });
      if (
        env.BETTER_AUTH_SECRET &&
        /YOUR_|change|example|dev-insecure/i.test(env.BETTER_AUTH_SECRET)
      )
        ctx.addIssue({
          code: "custom",
          path: ["BETTER_AUTH_SECRET"],
          message: "Replace placeholder secret",
        });
    }
  });
export type ServerEnv = z.infer<typeof serverEnvSchema>;
export function validateServerEnv(source: Record<string, unknown> = process.env): ServerEnv {
  const parsed = serverEnvSchema.safeParse(source);
  if (!parsed.success)
    throw new Error(
      `Invalid backend configuration: ${[...new Set(parsed.error.issues.map((issue) => issue.path.join(".")))].join(", ")}`,
    );
  return parsed.data;
}
