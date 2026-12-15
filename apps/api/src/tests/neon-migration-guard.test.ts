import { describe, expect, it } from "vitest";
import { neonPooledUrl, requireNeonDatabase } from "../database/migrate.js";

describe("Neon beta migration target guard", () => {
  const directUrl =
    "postgresql://operator:secret@ep-example.us-east-2.aws.neon.tech/faip_beta?sslmode=require";

  it("accepts only the confirmed TLS Neon direct endpoint", () => {
    const parsed = requireNeonDatabase(directUrl, "faip-neon-beta");
    expect(parsed.hostname).toBe("ep-example.us-east-2.aws.neon.tech");
  });

  it("rejects local databases and missing or wrong confirmation", () => {
    expect(() => requireNeonDatabase(directUrl, "")).toThrow();
    expect(() => requireNeonDatabase(directUrl, "production-db")).toThrow();
    expect(() =>
      requireNeonDatabase("postgres://x:y@127.0.0.1/faip_dev?sslmode=require", "faip-neon-beta"),
    ).toThrow();
  });

  it("requires TLS and rejects non-Neon or pooled migration endpoints", () => {
    expect(() => requireNeonDatabase(directUrl.replace("?sslmode=require", ""), "faip-neon-beta"))
      .toThrow();
    expect(() =>
      requireNeonDatabase(
        directUrl.replace("ep-example.us-east-2.aws.neon.tech", "db.example.com"),
        "faip-neon-beta",
      ),
    ).toThrow();
    expect(() =>
      requireNeonDatabase(
        directUrl.replace("ep-example", "ep-example-pooler"),
        "faip-neon-beta",
      ),
    ).toThrow();
  });

  it("keeps the operator direct and creates a Neon pooler hostname for runtime", () => {
    const direct = requireNeonDatabase(directUrl, "faip-neon-beta");
    const runtime = neonPooledUrl(direct);
    expect(direct.hostname).toBe("ep-example.us-east-2.aws.neon.tech");
    expect(runtime.hostname).toBe("ep-example-pooler.us-east-2.aws.neon.tech");
    expect(runtime.searchParams.get("sslmode")).toBe("require");
    expect(() => neonPooledUrl(runtime)).toThrow();
  });
});
