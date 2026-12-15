import { describe, expect, it, vi } from "vitest";
import { restrictExternalTestMailer } from "./external-email-policy.js";
describe("manual external email recipient boundary", () => {
  it("requires a nonempty exact-address list and rejects domains/wildcards", () => {
    for (const recipients of [
      undefined,
      [],
      ["*@example.test"],
      ["example.test"],
      "a@example.test",
    ])
      expect(() => restrictExternalTestMailer({ send: vi.fn() }, recipients)).toThrow();
  });
  it("sends only approved recipients through the existing transport", async () => {
    const send = vi.fn().mockResolvedValue(undefined);
    const mailer = restrictExternalTestMailer({ send }, ["approved@example.test"]);
    for (const kind of ["verification", "reset", "invitation"] as const) {
      await mailer.send({ to: "Approved@example.test", kind, url: "https://example.test" });
      await expect(
        mailer.send({ to: "other@example.test", kind, url: "https://example.test" }),
      ).rejects.toThrow("not authorised");
    }
    expect(send).toHaveBeenCalledTimes(3);
  });
  it("propagates transport failure without redirecting to another destination", async () => {
    const send = vi.fn().mockRejectedValue(new Error("transport unavailable"));
    const mailer = restrictExternalTestMailer({ send }, ["approved@example.test"]);
    await expect(
      mailer.send({ to: "approved@example.test", kind: "reset", url: "" }),
    ).rejects.toThrow("transport unavailable");
    expect(send).toHaveBeenCalledTimes(1);
  });
});
