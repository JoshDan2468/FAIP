import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Logger } from "pino";
import { validateServerEnv } from "../config/env.js";
import { createMailer } from "../integrations/mail.js";

const smtp = vi.hoisted(() => ({
  createTransport: vi.fn(),
  sendMail: vi.fn(),
}));

vi.mock("nodemailer", () => ({ default: { createTransport: smtp.createTransport } }));

const env = validateServerEnv({
  DATABASE_URL: "postgresql://local@127.0.0.1:5432/faip_dev",
  SMTP_HOST: "in-v3.mailjet.com",
  SMTP_PORT: "465",
  SMTP_SECURE: "true",
  SMTP_USER: "test-api-key",
  SMTP_PASSWORD: "test-secret-key",
  MAIL_FROM: "no-reply@faip.test",
  MAIL_FROM_NAME: "FAIP",
});

describe("transactional SMTP mailer", () => {
  afterEach(() => vi.useRealTimers());
  beforeEach(() => {
    smtp.createTransport.mockReset().mockReturnValue({ sendMail: smtp.sendMail });
    smtp.sendMail.mockReset().mockResolvedValue({ messageId: "local-test" });
  });

  it("uses authenticated implicit TLS and a structured sender for every mail type", async () => {
    const mailer = createMailer(env);
    await mailer.send({ to: "engineer@faip.test", kind: "verification", url: "https://faip.test" });
    smtp.sendMail.mockClear();
    expect(smtp.createTransport).toHaveBeenCalledWith(
      expect.objectContaining({
        host: "in-v3.mailjet.com",
        port: 465,
        secure: true,
        auth: { user: "test-api-key", pass: "test-secret-key" },
        connectionTimeout: 10000,
        dnsTimeout: 8000,
        logger: false,
        debug: false,
      }),
    );
    for (const kind of ["verification", "reset", "invitation"] as const) {
      await mailer.send({
        to: "engineer@faip.test",
        kind,
        url: `https://faip.test/${kind}?token=local-only`,
      });
    }
    expect(smtp.sendMail).toHaveBeenCalledTimes(3);
    for (const [index, kind] of (["verification", "reset", "invitation"] as const).entries()) {
      expect(smtp.sendMail.mock.calls[index]?.[0]).toMatchObject({
        from: { name: "FAIP", address: "no-reply@faip.test" },
        to: "engineer@faip.test",
      });
      expect(smtp.sendMail.mock.calls[index]?.[0].html).toContain(
        "Flow Assurance Intelligence Platform",
      );
      expect(smtp.sendMail.mock.calls[index]?.[0].html).toContain('lang="en"');
      expect(smtp.sendMail.mock.calls[index]?.[0].text).toContain(
        `https://faip.test/${kind}?token=local-only`,
      );
    }
  });

  it("requires STARTTLS for authenticated SMTP on Render Free's port 2525", async () => {
    const startTlsEnv = validateServerEnv({
      NODE_ENV: "production",
      DATABASE_URL: "postgresql://local@127.0.0.1:5432/faip_dev",
      AUTH_PROVIDER: "better-auth",
      AUTH_DATABASE_URL: "postgresql://identity@127.0.0.1:5432/faip_dev",
      AUTH_BASE_URL: "https://faip.test",
      FRONTEND_ORIGIN: "https://faip.test",
      BETTER_AUTH_SECRET: "a".repeat(64),
      SMTP_HOST: "in-v3.mailjet.com",
      SMTP_PORT: "2525",
      SMTP_SECURE: "false",
      SMTP_USER: "test-api-key",
      SMTP_PASSWORD: "test-secret-key",
      MAIL_FROM: "no-reply@faip.test",
    });

    await createMailer(startTlsEnv).send({
      to: "engineer@faip.test",
      kind: "verification",
      url: "https://faip.test",
    });

    expect(smtp.createTransport).toHaveBeenCalledWith(
      expect.objectContaining({
        host: "in-v3.mailjet.com",
        port: 2525,
        secure: false,
        requireTLS: true,
        auth: { user: "test-api-key", pass: "test-secret-key" },
      }),
    );
  });

  it("sends a compact verification link and the FAIP card without changing the signed token", async () => {
    const authEnv = validateServerEnv({
      DATABASE_URL: "postgresql://local@127.0.0.1:5432/faip_dev",
      FRONTEND_ORIGIN: "https://faip.test",
      AUTH_BASE_URL: "https://faip.test",
      MAIL_FROM: "no-reply@faip.test",
    });
    const token = `${"a".repeat(32)}.${"b".repeat(32)}.${"c".repeat(32)}`;
    const original = `https://faip.test/api/auth/verify-email?token=${token}&callbackURL=${encodeURIComponent("https://faip.test/verify-email")}`;
    await createMailer(authEnv).send({
      to: "engineer@faip.test",
      kind: "verification",
      url: original,
    });
    const sent = smtp.sendMail.mock.calls[0]?.[0];
    const compact = `https://faip.test/api/v?t=${token}`;
    expect(compact.length).toBeLessThan(original.length);
    expect(sent.text).toContain(compact);
    expect(sent.text).not.toContain(original);
    expect(sent.html).toContain("Verify your email");
    expect(sent.html).toContain("Verify email address");
    expect(sent.html).toContain(`href="${compact}"`);
    expect(sent.html).not.toContain("saaspocket");
  });

  it("keeps local Mailpit delivery unauthenticated", async () => {
    await createMailer(
      validateServerEnv({ DATABASE_URL: "postgresql://local@127.0.0.1:5432/faip_dev" }),
    ).send({ to: "local@example.test", kind: "reset", url: "http://localhost/reset" });
    expect(smtp.createTransport).toHaveBeenCalledWith(
      expect.objectContaining({
        host: "127.0.0.1",
        port: 1025,
        secure: false,
        auth: undefined,
      }),
    );
  });

  it("retries a confirmed connection timeout using the identical message", async () => {
    smtp.sendMail
      .mockRejectedValueOnce(
        Object.assign(new Error("temporary lookup failure"), {
          code: "ETIMEDOUT",
          command: "CONN",
        }),
      )
      .mockResolvedValueOnce({ messageId: "accepted" });
    const logError = vi.fn();
    const mailer = createMailer(env, { error: logError } as unknown as Pick<Logger, "error">);
    await mailer.send({
      to: "engineer@faip.test",
      kind: "verification",
      url: "https://faip.test/verify",
    });
    expect(smtp.sendMail).toHaveBeenCalledTimes(2);
    expect(smtp.sendMail.mock.calls[1]?.[0]).toEqual(smtp.sendMail.mock.calls[0]?.[0]);
    expect(logError).not.toHaveBeenCalled();
  });

  it("caps connection attempts at three with 250ms and 500ms backoff", async () => {
    vi.useFakeTimers();
    smtp.sendMail.mockRejectedValue(
      Object.assign(new Error("timeout"), { code: "ETIMEDOUT", command: "CONN" }),
    );
    const promise = createMailer(env).send({
      to: "approved@example.test",
      kind: "reset",
      url: "https://faip.test/reset?token=same-token",
    });
    const assertion = expect(promise).rejects.toThrow("Authentication email delivery unavailable");
    await vi.advanceTimersByTimeAsync(749);
    expect(smtp.sendMail).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1);
    await assertion;
    expect(smtp.sendMail).toHaveBeenCalledTimes(3);
    expect(
      smtp.sendMail.mock.calls.every((call) => call[0] === smtp.sendMail.mock.calls[0]![0]),
    ).toBe(true);
  });
  it.each(["DATA", "RCPT TO", "AUTH", undefined])(
    "never retries timeout at ambiguous or permanent stage %s",
    async (command) => {
      smtp.sendMail.mockRejectedValue(
        Object.assign(new Error("timeout"), { code: "ETIMEDOUT", command }),
      );
      await expect(
        createMailer(env).send({ to: "approved@example.test", kind: "reset", url: "" }),
      ).rejects.toThrow();
      expect(smtp.sendMail).toHaveBeenCalledTimes(1);
    },
  );
  it("does not retry DNS failures without confirmed connection timeout", async () => {
    smtp.sendMail.mockRejectedValue(
      Object.assign(new Error("DNS"), { code: "EDNS", command: "CONN" }),
    );
    await expect(
      createMailer(env).send({ to: "approved@example.test", kind: "reset", url: "" }),
    ).rejects.toThrow();
    expect(smtp.sendMail).toHaveBeenCalledTimes(1);
  });
  it("enforces an overall 25-second deadline and closes the in-flight private transport", async () => {
    vi.useFakeTimers();
    const close = vi.fn();
    smtp.createTransport.mockReturnValue({ sendMail: smtp.sendMail, close });
    smtp.sendMail.mockImplementation(() => new Promise(() => {}));
    const promise = createMailer(env).send({ to: "approved@example.test", kind: "reset", url: "" });
    const assertion = expect(promise).rejects.toThrow("Authentication email delivery unavailable");
    await vi.advanceTimersByTimeAsync(25000);
    await assertion;
    expect(close).toHaveBeenCalled();
    expect(smtp.sendMail).toHaveBeenCalledTimes(1);
  });
  it("does not retry failures after SMTP has connected", async () => {
    smtp.sendMail.mockRejectedValue(
      Object.assign(new Error("provider rejected sender"), {
        code: "EENVELOPE",
        command: "MAIL FROM",
        responseCode: 550,
      }),
    );
    const mailer = createMailer(env);
    await expect(
      mailer.send({ to: "engineer@faip.test", kind: "reset", url: "https://faip.test/reset" }),
    ).rejects.toThrow("Authentication email delivery unavailable");
    expect(smtp.sendMail).toHaveBeenCalledTimes(1);
  });

  it.each([
    {
      kind: "verification",
      failure: { code: "EDNS", command: "CONN" },
      category: "dns",
      code: "EDNS",
      command: "CONN",
      responseCode: null,
    },
    {
      kind: "reset",
      failure: { code: "ETIMEDOUT", command: "CONN" },
      category: "connection",
      code: "ETIMEDOUT",
      command: "CONN",
      responseCode: null,
    },
    {
      kind: "invitation",
      failure: { code: "ETLS", command: "STARTTLS" },
      category: "tls",
      code: "ETLS",
      command: "STARTTLS",
      responseCode: null,
    },
    {
      kind: "verification",
      failure: { code: "EAUTH", command: "AUTH PLAIN", responseCode: 535 },
      category: "authentication",
      code: "EAUTH",
      command: "AUTH",
      responseCode: 535,
    },
    {
      kind: "verification",
      failure: { code: "EENVELOPE", command: "MAIL FROM:<engineer@faip.test>", responseCode: 550 },
      category: "sender_rejection",
      code: "EENVELOPE",
      command: "MAIL FROM",
      responseCode: 550,
    },
    {
      kind: "verification",
      failure: {
        code: "token=private-link",
        command: "RCPT TO:<engineer@faip.test>",
        responseCode: 999,
      },
      category: "unknown",
      code: null,
      command: "RCPT TO",
      responseCode: null,
    },
  ] as const)(
    "classifies $category failures without logging sensitive fields",
    async ({ kind, failure, category, code, command, responseCode }) => {
      const logError = vi.fn();
      const logger = { error: logError } as unknown as Pick<Logger, "error">;
      smtp.sendMail.mockRejectedValue(
        Object.assign(new Error("test-secret-key token=private-link engineer@faip.test"), {
          ...failure,
          response: "550 test-secret-key token=private-link engineer@faip.test",
        }),
      );
      const mailer = createMailer(env, logger);
      await expect(
        mailer.send({
          to: "engineer@faip.test",
          kind,
          url: "https://faip.test/verify?token=private-link",
        }),
      ).rejects.toThrow("Authentication email delivery unavailable");
      expect(logError).toHaveBeenCalledExactlyOnceWith(
        {
          code: "MAIL_DELIVERY_FAILED",
          kind,
          smtpCode: code,
          smtpCommand: command,
          smtpResponseCode: responseCode,
          classification: category,
        },
        "Transactional email delivery failed",
      );
      expect(JSON.stringify(logError.mock.calls)).not.toMatch(
        /test-secret-key|private-link|engineer@faip\.test|550 test-secret-key/,
      );
    },
  );
});
