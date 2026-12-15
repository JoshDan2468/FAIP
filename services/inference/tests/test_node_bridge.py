"""Real loopback Node adapter -> Uvicorn -> copied artifacts smoke test."""
import json
import os
from pathlib import Path
import secrets
import socket
import subprocess
import sys
import time
import httpx
from faip_inference.config import ROOT


def test_node_calls_real_private_python_service():
    with socket.socket() as port_probe:
        port_probe.bind(("127.0.0.1", 0))
        port = port_probe.getsockname()[1]
    token = secrets.token_urlsafe(32)
    env = {**os.environ, "INFERENCE_SERVICE_TOKEN": token, "PYTHONDONTWRITEBYTECODE": "1"}
    process = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "faip_inference.api:app", "--host", "127.0.0.1", "--port", str(port), "--no-access-log", "--log-level", "critical"],
        cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        creationflags=subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0,
    )
    try:
        url = f"http://127.0.0.1:{port}"
        for _ in range(150):
            assert process.poll() is None, "Local inference service exited"
            try:
                response = httpx.get(url + "/ready", headers={"Authorization": "Bearer " + token}, timeout=1)
                if response.status_code == 200:
                    break
            except httpx.TransportError:
                pass
            time.sleep(0.1)
        else:
            raise AssertionError("Local inference service did not become ready")
        script = """
import {readFileSync} from 'node:fs';
import {createInferenceClient} from './apps/api/src/integrations/inference.ts';
const input=JSON.parse(readFileSync('services/inference/tests/fixtures/input.json','utf8'));
const result=await createInferenceClient({internalUrl:process.env.INFERENCE_INTERNAL_URL,serviceToken:process.env.INFERENCE_SERVICE_TOKEN}).predict(input);
console.log(JSON.stringify(result));
"""
        result = subprocess.run(["node", "--import", "tsx", "--input-type=module", "-e", script], cwd=ROOT.parents[1], env={**env, "INFERENCE_INTERNAL_URL": url}, capture_output=True, text=True, encoding="utf-8", timeout=30)
        assert result.returncode == 0, "Node adapter failed to call the local service"
        actual = json.loads(result.stdout)
        expected = json.loads((ROOT / "tests/fixtures/baselines.json").read_text(encoding="utf-8"))["baseline"]
        assert actual["prediction"] == expected
    finally:
        process.terminate()
        try:
            process.wait(timeout=10)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait(timeout=5)
