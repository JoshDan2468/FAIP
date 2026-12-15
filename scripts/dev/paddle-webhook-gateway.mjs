import { createServer, request } from "node:http";
import { pathToFileURL } from "node:url";

const webhook = "/api/webhooks/paddle/sandbox";
const maxBytes = 128 * 1024;
const timeoutMs = 10_000;

// The standalone entry point always uses port 4000. Tests supply a disposable mock port.
export function createWebhookGateway(upstreamPort = 4000) {
  const server = createServer({ headersTimeout: 5_000, requestTimeout: timeoutMs }, (incoming, response) => {
    function reply(status) {
      if (!response.headersSent && !response.destroyed) {
        response.writeHead(status, { Connection: "close", "Content-Length": "0" }).end();
      }
    }

    if (incoming.method !== "POST" || incoming.url !== webhook) {
      reply(404);
      return;
    }

    if (Number(incoming.headers["content-length"]) > maxBytes) {
      reply(413);
      return;
    }

    const chunks = [];
    let length = 0;
    let upstream;
    const timer = setTimeout(() => {
      reply(504);
      upstream?.destroy();
    }, timeoutMs);

    response.on("close", () => {
      clearTimeout(timer);
      upstream?.destroy();
    });
    incoming.on("error", () => reply(400));
    incoming.on("data", (chunk) => {
      length += chunk.length;
      if (length > maxBytes) {
        reply(413);
        return;
      }
      chunks.push(chunk);
    });
    incoming.on("end", () => {
      if (response.headersSent || response.destroyed) return;
      const headers = { "content-length": length };
      for (const name of ["content-type", "content-encoding", "paddle-signature"]) {
        const value = incoming.headers[name];
        if (value !== undefined) headers[name] = value;
      }

      upstream = request({ hostname: "127.0.0.1", port: upstreamPort, path: webhook, method: "POST", headers }, (result) => {
        // Paddle needs the status. Drain the API response without exposing its details.
        result.on("error", () => reply(502));
        result.resume();
        result.on("end", () => reply(result.statusCode ?? 502));
      });
      upstream.on("error", () => reply(502));
      upstream.end(Buffer.concat(chunks, length));
    });
  });

  function rejectSocket(_request, socket) {
    socket.end("HTTP/1.1 404 Not Found\r\nConnection: close\r\nContent-Length: 0\r\n\r\n");
  }
  server.on("connect", rejectSocket);
  server.on("upgrade", rejectSocket);
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const port = args.length === 0 ? 4001 : Number(args[1]);
  if (
    (args.length !== 0 && (args.length !== 2 || args[0] !== "--port" || !/^\d+$/.test(args[1]))) ||
    !Number.isInteger(port) || port < 1 || port > 65535
  ) {
    console.error("Usage: node scripts/dev/paddle-webhook-gateway.mjs [--port 1-65535]");
    process.exit(1);
  }

  const server = createWebhookGateway();
  server.on("error", (error) => {
    const explanations = new Map([
      ["EADDRINUSE", "The port is already in use. Choose a free port with --port."],
      ["EACCES", "Binding was denied. On Windows, check excluded TCP port ranges or choose another port with --port."],
      ["EPERM", "The operating system denied the bind. Check local security policy."],
      ["EADDRNOTAVAIL", "The IPv4 loopback address is unavailable. Check local network configuration."],
    ]);
    const code = /^[A-Z][A-Z0-9_]*$/.test(error.code ?? "") ? error.code : "UNKNOWN";
    const explanation = explanations.get(code) ?? "Check local socket availability.";
    console.error(`Could not listen on 127.0.0.1:${port} (${code}). ${explanation}`);
    process.exitCode = 1;
  });
  server.listen(port, "127.0.0.1", () => {
    console.log(`Development webhook gateway listening on http://127.0.0.1:${port}`);
  });
}
