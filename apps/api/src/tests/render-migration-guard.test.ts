import { describe, expect, it } from "vitest";
import { requireRenderBetaDatabase } from "../database/migrate.js";

describe("Render beta migration target guard", () => {
  const cloudUrl =
    "postgresql://operator:secret@dpg-example-a.oregon-postgres.render.com/faip_beta?sslmode=require";
  it("accepts only confirmed TLS Render beta targets", () => {
    const parsed = requireRenderBetaDatabase(cloudUrl, "faip-beta-db");
    expect(parsed.hostname).toBe("dpg-example-a.oregon-postgres.render.com");
  });
  it("rejects local databases and missing or wrong confirmation", () => {
    expect(() => requireRenderBetaDatabase(cloudUrl, "")).toThrow();
    expect(() => requireRenderBetaDatabase(cloudUrl, "production-db")).toThrow();
    expect(() =>
      requireRenderBetaDatabase(
        "postgres://x:y@127.0.0.1/faip_dev?sslmode=require",
        "faip-beta-db",
      ),
    ).toThrow();
  });
  it("rejects non-TLS and non-Render database targets", () => {
    expect(() =>
      requireRenderBetaDatabase(cloudUrl.replace("?sslmode=require", ""), "faip-beta-db"),
    ).toThrow();
    expect(() =>
      requireRenderBetaDatabase(
        cloudUrl.replace("dpg-example-a.oregon-postgres.render.com", "db.example.com"),
        "faip-beta-db",
      ),
    ).toThrow();
  });
});
