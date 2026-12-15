import nodemailer from "nodemailer";
import type { Logger } from "pino";
import type { ServerEnv } from "../config/env.js";
export interface AuthMail {
  to: string;
  kind: "verification" | "reset" | "invitation";
  url: string;
  code?: string;
}
export interface Mailer {
  send(message: AuthMail): Promise<void>;
}

type MailFailureCategory =
  "dns" | "connection" | "tls" | "authentication" | "sender_rejection" | "unknown";

const knownCodes = new Set([
  "EDNS",
  "ENOTFOUND",
  "EAI_AGAIN",
  "ETIMEOUT",
  "ECONNECTION",
  "ETIMEDOUT",
  "ESOCKET",
  "ECONNREFUSED",
  "ECONNRESET",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "ETLS",
  "CERT_HAS_EXPIRED",
  "UNABLE_TO_VERIFY_LEAF_SIGNATURE",
  "ERR_TLS_CERT_ALTNAME_INVALID",
  "EAUTH",
  "ENOAUTH",
  "EOAUTH2",
  "EENVELOPE",
]);

function safeSmtpCommand(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const command = value.trim().toUpperCase();
  if (["CONN", "EHLO", "HELO", "STARTTLS", "DATA", "QUIT"].includes(command)) return command;
  if (command === "AUTH" || command.startsWith("AUTH ")) return "AUTH";
  if (command === "MAIL FROM" || command.startsWith("MAIL FROM:")) return "MAIL FROM";
  if (command === "RCPT TO" || command.startsWith("RCPT TO:")) return "RCPT TO";
  return null;
}

function safeMailFailure(error: unknown): {
  smtpCode: string | null;
  smtpCommand: string | null;
  smtpResponseCode: number | null;
  classification: MailFailureCategory;
} {
  const failure = error && typeof error === "object" ? (error as Record<string, unknown>) : {};
  const smtpCode =
    typeof failure.code === "string" && knownCodes.has(failure.code) ? failure.code : null;
  const smtpCommand = safeSmtpCommand(failure.command);
  const smtpResponseCode =
    typeof failure.responseCode === "number" &&
    Number.isInteger(failure.responseCode) &&
    failure.responseCode >= 200 &&
    failure.responseCode <= 599
      ? failure.responseCode
      : null;
  let classification: MailFailureCategory = "unknown";
  if (["EDNS", "ENOTFOUND", "EAI_AGAIN"].includes(smtpCode ?? "")) classification = "dns";
  else if (
    [
      "ETLS",
      "CERT_HAS_EXPIRED",
      "UNABLE_TO_VERIFY_LEAF_SIGNATURE",
      "ERR_TLS_CERT_ALTNAME_INVALID",
    ].includes(smtpCode ?? "")
  )
    classification = "tls";
  else if (
    ["EAUTH", "ENOAUTH", "EOAUTH2"].includes(smtpCode ?? "") ||
    (smtpCommand === "AUTH" && smtpResponseCode !== null && smtpResponseCode >= 400)
  )
    classification = "authentication";
  else if (smtpCommand === "MAIL FROM" && smtpResponseCode !== null && smtpResponseCode >= 500)
    classification = "sender_rejection";
  else if (
    [
      "ECONNECTION",
      "ETIMEDOUT",
      "ESOCKET",
      "ECONNREFUSED",
      "ECONNRESET",
      "EHOSTUNREACH",
      "ENETUNREACH",
      "ETIMEOUT",
    ].includes(smtpCode ?? "")
  )
    classification = "connection";
  return { smtpCode, smtpCommand, smtpResponseCode, classification };
}

const verificationTokenPattern = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;

function verificationLink(url: string, env: ServerEnv): string {
  if (!env.AUTH_BASE_URL) return url;
  try {
    const original = new URL(url);
    const token = original.searchParams.get("token");
    const callback = original.searchParams.get("callbackURL");
    if (
      original.origin !== env.AUTH_BASE_URL ||
      original.pathname !== "/api/auth/verify-email" ||
      !token ||
      token.length > 4096 ||
      !verificationTokenPattern.test(token) ||
      (callback !== `${env.FRONTEND_ORIGIN}/verify-email` && callback !== "/")
    )
      return url;
    const short = new URL("/api/v", env.AUTH_BASE_URL);
    short.searchParams.set("t", token);
    return short.toString();
  } catch {
    return url;
  }
}

function escapeHtml(value: string): string {
  return value.replace(
    /[&<>"']/g,
    (character) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[character]!,
  );
}

function renderBrandedEmail(
  link: string,
  home: string,
  content: {
    heading: string;
    explanation: string;
    action: string;
    expiry: string;
    notice: string;
    code?: string;
  },
): string {
  const { code } = content;
  const href = escapeHtml(link);
  const homeHref = escapeHtml(home);
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(content.heading)}</title></head>
<body style="margin:0;padding:0;background:#f4f6fa;font-family:Arial,Helvetica,sans-serif;color:#172338;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(content.explanation)}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#f4f6fa;"><tr><td align="center" style="padding:40px 14px;">
<table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:18px;overflow:hidden;box-shadow:0 10px 34px #17345312;">
<tr><td align="center" bgcolor="#071726" style="padding:62px 24px 56px;background:#071726;background-image:linear-gradient(155deg,#06131f 16%,#0a2441 60%,#125a87 83%,#506bd3 100%);color:#ffffff;">
<div style="display:inline-block;width:52px;height:52px;line-height:52px;border-radius:14px;background:#26b7bd;color:#062236;font-size:28px;font-weight:800;text-align:center;">F</div>
<div style="margin-top:22px;font-size:40px;font-weight:700;letter-spacing:-2px;line-height:1;">FAIP</div>
<div style="margin-top:9px;color:#d3e6f3;font-size:13px;letter-spacing:1.3px;text-transform:uppercase;">Flow Assurance Intelligence Platform</div>
</td></tr>
<tr><td height="7" bgcolor="#1d63d8" style="height:7px;background:#1d63d8;background-image:linear-gradient(90deg,#146eab,#2d87ca 42%,#556de5 74%,#d4a8c9);font-size:0;line-height:0;">&nbsp;</td></tr>
<tr><td align="center" style="padding:56px 42px 24px;">
<h1 style="margin:0;color:#172338;font-size:27px;line-height:1.2;letter-spacing:-.6px;">${escapeHtml(content.heading)}</h1>
<p style="max-width:430px;margin:17px auto 0;color:#657184;font-size:16px;line-height:1.6;">${escapeHtml(content.explanation)}</p>
${
  code
    ? `<p style="margin:37px auto 0;padding:16px;background:#edf5f9;border-radius:8px;color:#172338;font-family:monospace;font-size:30px;font-weight:700;letter-spacing:6px;">${escapeHtml(code)}</p>
<p style="margin:21px 0 0;color:#748195;font-size:13px;line-height:1.55;">Enter this code in FAIP. It expires in 10 minutes.</p>`
    : `<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:37px auto 0;"><tr><td align="center" bgcolor="#2258df" style="border-radius:8px;background:#2258df;"><a href="${href}" style="display:inline-block;min-width:170px;padding:17px 24px;color:#ffffff;font-size:16px;font-weight:700;text-decoration:none;">${escapeHtml(content.action)}</a></td></tr></table>
<p style="margin:21px 0 0;color:#748195;font-size:13px;line-height:1.55;">${escapeHtml(content.expiry)} If the button does not open, <a href="${href}" style="color:#2258df;text-decoration:underline;">open the secure link</a>.</p>`
}
</td></tr>
<tr><td style="padding:24px 42px 42px;"><div style="border-top:1px dashed #d7dee8;"></div><p style="margin:26px 0 0;color:#657184;font-size:14px;line-height:1.55;text-align:center;">${escapeHtml(content.notice)}</p><p style="margin:32px 0 0;text-align:center;"><a href="${homeHref}" style="color:#657184;font-size:13px;text-decoration:underline;">FAIP</a></p></td></tr>
</table></td></tr></table></body></html>`;
}

export function renderVerificationHtml(link: string, home: string, code?: string): string {
  return renderBrandedEmail(link, home, {
    heading: "Verify your email",
    explanation:
      "Welcome to FAIP. Confirm your email address to access your flow assurance workspace.",
    action: "Verify email address",
    expiry: "This link expires in one hour.",
    notice: "If you did not create a FAIP account, you can ignore this email.",
    code,
  });
}

export function renderAuthenticationHtml(message: AuthMail, home: string): string {
  if (message.kind === "verification")
    return renderVerificationHtml(message.url, home, message.code);
  const reset = message.kind === "reset";
  return renderBrandedEmail(message.url, home, {
    heading: reset ? "Reset your password" : "Join your FAIP organisation",
    explanation: reset
      ? "A password reset was requested for your FAIP account. Choose a new password using the secure link below."
      : "You have been invited to collaborate in a FAIP organisation workspace. Sign in with the invited email to review your invitation.",
    action: reset ? "Choose a new password" : "Review invitation",
    expiry: reset
      ? "This single-use link expires in one hour."
      : "This invitation expires in seven days.",
    notice: reset
      ? "If you did not request this reset, ignore this email. Your password changes only when you complete the reset."
      : "If you did not expect this invitation, you can ignore this email.",
  });
}

export function createMailer(
  env: ServerEnv,
  logger?: Pick<Logger, "error"> & Partial<Pick<Logger, "info">>,
): Mailer {
  const transportOptions = {
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    requireTLS: Boolean(env.SMTP_USER && !env.SMTP_SECURE),
    auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD } : undefined,
    // DNS resolution is part of Nodemailer's connection deadline. Give DNS
    // room to recover from slow resolution without exhausting that deadline.
    connectionTimeout: 10000,
    socketTimeout: 10000,
    greetingTimeout: 5000,
    dnsTimeout: 8000,
    logger: false,
    debug: false,
  };
  return {
    async send(message) {
      try {
        const link =
          message.kind === "verification" ? verificationLink(message.url, env) : message.url;
        const mail = {
          from: { name: env.MAIL_FROM_NAME, address: env.MAIL_FROM },
          to: message.to,
          subject:
            message.kind === "verification"
              ? "Verify your FAIP email address"
              : message.kind === "invitation"
                ? "Join your FAIP organisation"
                : "Reset your FAIP password",
          text: message.code
            ? `Welcome to FAIP.

Your verification code is ${message.code}.
It expires in 10 minutes.

If you did not create this account, ignore this email.

FAIP Team`
            : message.kind === "verification"
              ? `Verify your FAIP email to access your workspace. This link expires in one hour:\n${link}\nIf you did not create a FAIP account, ignore this message.`
              : `${message.kind === "invitation" ? "Accept your organisation invitation" : "Reset your password"} using this link:\n${message.url}\n${message.kind === "invitation" ? "This invitation expires in seven days." : "This single-use link expires in one hour."}
If you did not expect this, ignore this message.`,
          html: renderAuthenticationHtml({ ...message, url: link }, env.FRONTEND_ORIGIN),
        };
        const deadline = Date.now() + 25000;
        for (let attempt = 0; attempt < 3; attempt++) {
          const remaining = deadline - Date.now();
          if (remaining <= 0)
            throw Object.assign(new Error("Delivery deadline reached"), {
              code: "ETIMEDOUT",
              command: "DELIVERY",
            });
          // A private transport per attempt lets the deadline close only this send.
          const transport = nodemailer.createTransport(transportOptions);
          let timer: ReturnType<typeof setTimeout> | undefined;
          logger?.info?.(
            { code: "MAIL_DELIVERY_ATTEMPT", kind: message.kind, attempt: attempt + 1 },
            "Transactional email attempt",
          );
          try {
            const result = await Promise.race([
              transport.sendMail(mail),
              new Promise<never>((_resolve, reject) => {
                timer = setTimeout(() => {
                  transport.close?.();
                  reject(
                    Object.assign(new Error("Delivery deadline reached"), {
                      code: "ETIMEDOUT",
                      command: "DELIVERY",
                    }),
                  );
                }, remaining);
              }),
            ]);
            if (result?.accepted?.length) {
              logger?.info?.(
                { code: "SMTP_MESSAGE_ACCEPTED", kind: message.kind },
                "SMTP relay accepted a transactional message",
              );
            }
            return;
          } catch (error) {
            const failure = safeMailFailure(error);
            if (
              attempt === 2 ||
              failure.smtpCode !== "ETIMEDOUT" ||
              failure.smtpCommand !== "CONN" ||
              failure.smtpResponseCode !== null ||
              Date.now() + 250 * (attempt + 1) >= deadline
            )
              throw error;
            logger?.info?.(
              {
                code: "MAIL_DELIVERY_RETRY",
                kind: message.kind,
                attempt: attempt + 1,
                classification: "connection",
              },
              "Retrying confirmed pre-submission connection timeout",
            );
            await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)));
          } finally {
            if (timer !== undefined) clearTimeout(timer);
            transport.close?.();
          }
        }
      } catch (error) {
        logger?.error(
          { code: "MAIL_DELIVERY_FAILED", kind: message.kind, ...safeMailFailure(error) },
          "Transactional email delivery failed",
        );
        throw new Error("Authentication email delivery unavailable");
      }
    },
  };
}
