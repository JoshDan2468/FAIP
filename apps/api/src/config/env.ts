import { z } from "zod";

const serverEnvSchema = z.object({
  PORT: z
    .string()
    .default("4000")
    .transform((val) => {
      const parsed = parseInt(val, 10);
      if (isNaN(parsed) || parsed <= 0) {
        throw new Error("PORT must be a positive integer");
      }
      return parsed;
    }),
  NODE_ENV: z.enum(["development", "test", "staging", "production"]).default("development"),
  FRONTEND_ORIGIN: z.string().url().default("http://localhost:5173"),
  DATABASE_URL: z
    .string()
    .default("postgresql://postgres:postgres@localhost:5432/faip_dev?schema=public"),
  SESSION_SECRET: z
    .string()
    .min(16, "SESSION_SECRET must be at least 16 characters in development (32+ in production)")
    .default("dev-insecure-session-secret-change-in-production-min-32-chars"),
  INFERENCE_SERVICE_URL: z.string().url().default("http://localhost:8000"),
  INTERNAL_SERVICE_KEY: z.string().default("dev-internal-service-token-do-not-use-in-production"),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

export function validateServerEnv(envObj = process.env): ServerEnv {
  const result = serverEnvSchema.safeParse(envObj);

  if (!result.success) {
    console.error("❌ Invalid backend environment configuration:", result.error.format());
    throw new Error(
      `Invalid backend environment variables: ${result.error.issues
        .map((i) => `${i.path.join(".")}: ${i.message}`)
        .join(", ")}`,
    );
  }

  return result.data;
}

export const serverEnv = validateServerEnv();
