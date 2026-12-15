import { randomInt } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { generateEmailCode } from "../modules/auth/email-verification.js";

vi.mock("node:crypto", async (importOriginal) => ({
  ...(await importOriginal<typeof import("node:crypto")>()),
  randomInt: vi.fn(),
}));

describe("email verification code generation", () => {
  it.each([
    [0, "000000"],
    [42, "000042"],
    [999999, "999999"],
  ])("formats the random sample %i as six digits", (sample, expected) => {
    vi.mocked(randomInt).mockImplementationOnce(() => sample);
    expect(generateEmailCode()).toBe(expected);
    expect(randomInt).toHaveBeenLastCalledWith(1_000_000);
  });
});
