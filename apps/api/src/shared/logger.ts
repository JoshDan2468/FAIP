import pino from "pino";
export function createLogger(level = "info") {
  return pino({
    level,
    base: { service: "faip-api" },
    redact: {
      paths: ["password", "token", "cookie", "authorization", "databaseUrl", "req", "res", "err"],
      censor: "[REDACTED]",
    },
  });
}
