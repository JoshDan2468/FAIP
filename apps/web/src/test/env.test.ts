import { describe, expect, it } from "vitest";
import { validatePublicEnv, publicEnvSchema } from "@/lib/env";

describe("Frontend Environment Validation", () => {
  it("provides sensible defaults for local development", () => {
    const validated = validatePublicEnv({});
    expect(validated.VITE_APP_NAME).toBe("FAIP — Flow Assurance Intelligence Platform");
    expect(validated.VITE_APP_ENV).toBe("development");
    expect(validated.VITE_API_BASE_URL).toBe("http://localhost:4000/api");
    expect(validated.VITE_ENABLE_DEMO_MODE).toBe(false);
  });

  it("correctly parses and transforms custom values", () => {
    const custom = validatePublicEnv({
      VITE_APP_NAME: "Custom FAIP Platform",
      VITE_APP_ENV: "staging",
      VITE_API_BASE_URL: "https://api.staging.faip.example/api",
      VITE_ENABLE_DEMO_MODE: "false",
    });

    expect(custom.VITE_APP_NAME).toBe("Custom FAIP Platform");
    expect(custom.VITE_APP_ENV).toBe("staging");
    expect(custom.VITE_API_BASE_URL).toBe("https://api.staging.faip.example/api");
    expect(custom.VITE_ENABLE_DEMO_MODE).toBe(false);
  });

  it("rejects invalid URLs for VITE_API_BASE_URL", () => {
    expect(() =>
      validatePublicEnv({
        VITE_API_BASE_URL: "not-a-valid-url",
      }),
    ).toThrowError(/Invalid frontend environment variables/);
  });

  it("does not expose or include unknown server variables in the parsed schema", () => {
    const raw = {
      VITE_APP_NAME: "FAIP",
      DATABASE_URL: "postgresql://secret:secret@db:5432/db",
      SESSION_SECRET: "super-secret-key",
    };

    const validated = validatePublicEnv(raw);
    expect((validated as Record<string, unknown>)["DATABASE_URL"]).toBeUndefined();
    expect((validated as Record<string, unknown>)["SESSION_SECRET"]).toBeUndefined();
  });
});
