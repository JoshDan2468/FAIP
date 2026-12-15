import { describe, expect, it } from "vitest";
import {
  adminUserQuerySchema,
  adminOrganisationQuerySchema,
  adminAuditQuerySchema,
} from "@faip/contracts";
import { requireFreshAdministrator } from "../modules/admin/authorization.js";
const identity = {
  userId: "00000000-0000-4000-8000-000000000001",
  sessionId: "test",
  mfaEnabled: true,
  mfaVerifiedAt: new Date().toISOString(),
  expiresAt: new Date(Date.now() + 60000).toISOString(),
};
describe("platform reporting boundary", () => {
  it("requires finite, non-future session freshness and never interprets its absence as MFA", () => {
    for (const authenticatedAt of [
      undefined,
      "invalid",
      new Date(Date.now() - 360000).toISOString(),
      new Date(Date.now() + 60000).toISOString(),
    ])
      expect(() =>
        requireFreshAdministrator({ ...identity, ...(authenticatedAt ? { authenticatedAt } : {}) }),
      ).toThrow();
    expect(() =>
      requireFreshAdministrator({ ...identity, authenticatedAt: new Date().toISOString() }),
    ).not.toThrow();
  });
  it("rejects missing, disabled, stale and future MFA evidence", () => {
    const current = { ...identity, authenticatedAt: new Date().toISOString() };
    for (const mfaVerifiedAt of [
      undefined,
      new Date(Date.now() - 360000).toISOString(),
      new Date(Date.now() + 60000).toISOString(),
    ])
      expect(() => requireFreshAdministrator({ ...current, mfaVerifiedAt })).toThrow();
    expect(() => requireFreshAdministrator({ ...current, mfaEnabled: false })).toThrow();
  });
  it("bounds and validates directory/audit queries before SQL", () => {
    expect(adminUserQuerySchema.parse({})).toMatchObject({
      page: 1,
      size: 25,
      direction: "desc",
      sort: "createdAt",
    });
    for (const query of [
      { page: 10001 },
      { size: 51 },
      { status: "owner" },
      { sort: "password" },
      { q: "x".repeat(101) },
      { organisationId: identity.userId },
    ])
      expect(adminUserQuerySchema.safeParse(query).success).toBe(false);
    expect(adminOrganisationQuerySchema.safeParse({ sort: "email" }).success).toBe(false);
    expect(adminAuditQuerySchema.safeParse({ organisationId: "not-a-uuid" }).success).toBe(false);
    expect(adminAuditQuerySchema.safeParse({ action: "auth.login;select" }).success).toBe(false);
  });
});
