import { z } from "zod";

/**
 * Schema for public frontend environment variables in @faip/web.
 *
 * Rules:
 * - Only variables prefixed with VITE_ are accessible in client code.
 * - Never include server credentials, database strings, or private API keys.
 * - Defaults are provided so local development works smoothly out of the box.
 */
export const publicEnvSchema = z.object({
  VITE_APP_NAME: z.string().default("FAIP — Flow Assurance Intelligence Platform"),
  VITE_APP_ENV: z.enum(["development", "test", "staging", "production"]).default("development"),
  VITE_API_BASE_URL: z.string().url().default("http://localhost:4000/api"),
  VITE_ENABLE_DEMO_MODE: z
    .string()
    .default("false")
    .transform((val) => val === "true" || val === "1"),
});

export type PublicEnv = z.infer<typeof publicEnvSchema>;

/**
 * Validates frontend environment variables at initialization time.
 * In Vite, variables are provided on import.meta.env.
 */
export function validatePublicEnv(
  source: Record<string, unknown> = import.meta.env ?? {},
): PublicEnv {
  const result = publicEnvSchema.safeParse(source);

  if (!result.success) {
    console.error("❌ Invalid frontend environment configuration:", result.error.format());
    const issues = result.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join(", ");
    throw new Error(`Invalid frontend environment variables: ${issues}`);
  }

  return result.data;
}

export const env: PublicEnv = validatePublicEnv();
