import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { test } from "node:test";
import { createWebhookGateway } from "./paddle-webhook-gateway.mjs";

const route = "/api/webhooks/paddle/sandbox";

async function listen(t, server) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve) => {
    server.close(resolve);
    server.closeAllConnections();
  }));
  return server.address().port;
}

test("only the exact POST is forwarded, with original bytes and signature", async (t) => {
  const received = [];
  const upstream = await listen(t, createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    received.push({ body: Buffer.concat(chunks), signature: req.headers["paddle-signature"], path: req.url, method: req.method });
    res.writeHead(200).end("mock private response");
  }));
  const port = await listen(t, createWebhookGateway(upstream));
  const base = "http://127.0.0.1:" + port;

  for (const [method, path] of [
    ["GET", route], ["OPTIONS", route], ["HEAD", route],
    ["POST", route + "/"], ["POST", route + "?extra=1"],
    ["POST", "/api/v1/admin/access"], ["GET", "/"],
  ]) {
    assert.equal((await fetch(base + path, { method })).status, 404);
  }

  const tooLarge = Buffer.alloc(128 * 1024 + 1);
  assert.equal((await fetch(base + route, { method: "POST", body: tooLarge })).status, 413);
  assert.equal((await fetch(base + route, {
    method: "POST", duplex: "half",
    body: new ReadableStream({ start(controller) { controller.enqueue(tooLarge); controller.close(); } }),
  })).status, 413);
  assert.equal(received.length, 0);

  const body = Buffer.from(' { "name": "caf\u00e9" }\r\n');
  const signature = "ts=123;h1=fixture";
  const response = await fetch(base + route, {
    method: "POST", body, headers: { "Content-Type": "application/json", "Paddle-Signature": signature },
  });
  assert.equal(response.status, 200);
  assert.equal(await response.text(), "");
  assert.deepEqual(received, [{ body, signature, path: route, method: "POST" }]);
});

test("an upstream disconnect produces a generic gateway error", async (t) => {
  const upstream = await listen(t, createServer((req) => req.socket.destroy()));
  const port = await listen(t, createWebhookGateway(upstream));
  const response = await fetch("http://127.0.0.1:" + port + route, { method: "POST" });
  assert.equal(response.status, 502);
  assert.equal(await response.text(), "");
});
