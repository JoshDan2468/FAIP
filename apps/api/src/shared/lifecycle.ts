import type { Express } from "express";
import type { Server } from "node:http";

export function listen(app: Express, port: number, host: string): Promise<Server> {
  return new Promise((resolve, reject) => {
    const server = app.listen(port, host);
    server.requestTimeout = 15000;
    server.headersTimeout = 10000;
    server.keepAliveTimeout = 5000;
    server.once("error", reject);
    server.once("listening", () => {
      server.off("error", reject);
      resolve(server);
    });
  });
}
export async function shutdown(
  server: Server,
  closeDatabase: () => Promise<void>,
  timeoutMs = 10000,
) {
  const deadline = setTimeout(() => server.closeAllConnections(), timeoutMs);
  deadline.unref();
  try {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  } finally {
    clearTimeout(deadline);
    await closeDatabase();
  }
}
