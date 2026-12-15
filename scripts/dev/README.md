# Local Paddle webhook gateway

Use this gateway for temporary sandbox testing. It listens on loopback port 4001
and forwards only the exact POST path to FAIP on loopback port 4000. It preserves
the request body bytes and Paddle-Signature header, caps bodies at 128 KiB, and
returns the upstream status with an empty response body.

From the repository root, run the tests with:

```powershell
node --test scripts/dev/paddle-webhook-gateway.test.mjs
```

When ready, start the gateway in one PowerShell window:

```powershell
node scripts/dev/paddle-webhook-gateway.mjs
```

With cloudflared installed, start the temporary tunnel in another window:

```powershell
cloudflared tunnel --url http://127.0.0.1:4001
```

Copy the HTTPS hostname printed by cloudflared. Substitute it below and check
the public route restrictions before registering the URL in Paddle.

```powershell
$base = 'https://YOUR-TUNNEL-HOST.trycloudflare.com'
curl.exe -i "$base/api/v1/admin/access"
curl.exe -i "$base/api/webhooks/paddle/sandbox"
curl.exe -i -X POST "$base/api/webhooks/paddle/sandbox/extra"
curl.exe -i -X POST -H "Content-Type: application/json" --data "{}" "$base/api/webhooks/paddle/sandbox"
```

The first three requests should return 404. The last should return 503 if the
local API is running with billing disabled, or 502 if the API is stopped.
A signed Paddle delivery is needed to test signature verification end to end.

Register the HTTPS hostname followed by /api/webhooks/paddle/sandbox in the
Paddle sandbox notification destination. Press Ctrl+C in the tunnel terminal
first and then in the gateway terminal to stop the setup. Deactivate the
temporary Paddle destination when finished. A new Quick Tunnel uses a new
hostname.
