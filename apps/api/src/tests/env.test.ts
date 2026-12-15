import { describe, it, expect } from "vitest";
import { validateServerEnv } from "../config/env.js";
import { requireLocalDatabase } from "../database/migrate.js";
const base = { DATABASE_URL: "postgresql://local@127.0.0.1:5432/faip_dev" };
describe("environment and migration guards", () => {
  it("requires separate identity credentials and accepts a complete HTTPS production configuration", () => {
    const production = {
      ...base,
      NODE_ENV: "production",
      AUTH_PROVIDER: "better-auth",
      AUTH_DATABASE_URL: "postgresql://identity@127.0.0.1:5432/faip_dev",
      AUTH_BASE_URL: "https://faip.test",
      FRONTEND_ORIGIN: "https://faip.test",
      BETTER_AUTH_SECRET: "a".repeat(64),
      SMTP_SECURE: "true",
      SMTP_USER: "test-smtp-user",
      SMTP_PASSWORD: "test-smtp-password",
      MAIL_FROM: "no-reply@faip.test",
      MAIL_FROM_NAME: "FAIP",
    };
    expect(validateServerEnv(production).AUTH_PROVIDER).toBe("better-auth");
    expect(() =>
      validateServerEnv({ ...production, AUTH_DATABASE_URL: base.DATABASE_URL }),
    ).toThrow();
    expect(() =>
      validateServerEnv({
        ...production,
        BETTER_AUTH_SECRET: "YOUR_RANDOM_SECRET_AT_LEAST_32_CHARACTERS",
      }),
    ).toThrow();
    expect(() =>
      validateServerEnv({ ...production, AUTH_BASE_URL: "https://other.test" }),
    ).toThrow();
    expect(
      validateServerEnv({ ...production, SMTP_PORT: "2525", SMTP_SECURE: "false" }).SMTP_SECURE,
    ).toBe(false);
    expect(() => validateServerEnv({ ...production, SMTP_PASSWORD: undefined })).toThrow();
    expect(() => validateServerEnv({ ...production, MAIL_FROM: "no-reply@faip.example" })).toThrow();
  });
  it("validates local defaults without creating connections", () => {
    expect(validateServerEnv(base).PORT).toBe(4000);
    expect(validateServerEnv(base).MAIL_FROM_NAME).toBe("FAIP");
    expect(validateServerEnv(base).INFERENCE_DEMO_ENABLED).toBe(false);
    expect(() => validateServerEnv({ ...base, INFERENCE_DEMO_ENABLED: "true" })).toThrow();
  });
  it("refuses to enable the internal model demonstration in production", () => {
    const production = {
      ...base,
      NODE_ENV: "production",
      AUTH_PROVIDER: "better-auth",
      AUTH_DATABASE_URL: "postgresql://identity@127.0.0.1:5432/faip_dev",
      AUTH_BASE_URL: "https://faip.test",
      FRONTEND_ORIGIN: "https://faip.test",
      BETTER_AUTH_SECRET: "a".repeat(64),
      SMTP_SECURE: "true",
      SMTP_USER: "test-user",
      SMTP_PASSWORD: "test-password",
      MAIL_FROM: "no-reply@faip.test",
      INFERENCE_DEMO_ENABLED: "true",
    };
    expect(() => validateServerEnv(production)).toThrow(/INFERENCE_DEMO_ENABLED/);
  });
  it("rejects incomplete SMTP credentials and unsafe sender names", () => {
    expect(() => validateServerEnv({ ...base, SMTP_USER: "user" })).toThrow();
    expect(() => validateServerEnv({ ...base, SMTP_PASSWORD: "password" })).toThrow();
    expect(() => validateServerEnv({ ...base, MAIL_FROM_NAME: "FAIP\r\nBcc: attacker@example.test" })).toThrow();
  });
  it.each(["0", "65536", "4000junk", "-1", "1.5"])("rejects port %s", (PORT) =>
    expect(() => validateServerEnv({ ...base, PORT })).toThrow(),
  );
  it.each([
    {},
    { DATABASE_URL: "https://example.com" },
    { ...base, FRONTEND_ORIGIN: "http://localhost:5173/path" },
    { ...base, NODE_ENV: "production" },
    { ...base, AUTH_PROVIDER: "demo" },
  ])("rejects unsafe configuration", (source) => expect(() => validateServerEnv(source)).toThrow());
  it("never prints connection secrets in validation errors", () => {
    expect(() => validateServerEnv({ DATABASE_URL: "password-secret" })).toThrow(
      /^Invalid backend configuration: DATABASE_URL$/,
    );
  });
  it.each([
    "postgres://u@remote.example/faip_dev",
    "postgres://u@localhost/production",
    "postgres://u@localhost/postgres",
    "postgres://u@localhost/faip_dev?host=remote.example",
  ])("rejects unsafe migration destination %s", (url) =>
    expect(() => requireLocalDatabase(url)).toThrow(),
  );
});
