import { describe, expect, it } from "vitest";
import { hasSessionCookie } from "../lib/session-cookie";

describe("Better Auth session cookie detection", () => {
  it("does not treat invitation and preference cookies as an authenticated session", () => {
    expect(hasSessionCookie("faip_pending_invite=opaque; theme=light")).toBe(false);
    expect(hasSessionCookie("")).toBe(false);
  });

  it("recognizes the default and secure production session cookies", () => {
    expect(hasSessionCookie("better-auth.session_token=opaque")).toBe(true);
    expect(hasSessionCookie("theme=light; __Secure-better-auth.session_token=opaque")).toBe(true);
  });

  it("matches cookie names exactly", () => {
    expect(hasSessionCookie("not-better-auth.session_token=opaque")).toBe(false);
  });
});
