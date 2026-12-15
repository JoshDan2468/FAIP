"""Compare the actual legacy endpoint and copied pipeline using identical artifacts."""
import ast
import hashlib
import importlib.util
import json
from io import BytesIO
from pathlib import Path
import pytest
import numpy as np
from pypdf import PdfReader
from fastapi.testclient import TestClient
from faip_inference.api import create_app
from faip_inference.config import ROOT, Settings
from faip_inference.loading import load_models, MODEL_VERSION
from faip_inference.prediction import predict, compute_features, simulate_shutdown_restart
from faip_inference.schemas import InputData

SOURCE = ROOT.parents[1] / "apps/api/flowassurance_modelv2_1-main"
TOKEN = "disposable-service-test-token-0123456789"
BASE = json.loads((ROOT / "tests/fixtures/input.json").read_text())
CASES = {
    "baseline": BASE,
    "dry": {**BASE, "Q_water": 0.0},
    "warm": {**BASE, "T_seawater": 35.0, "T_inlet": 60.0},
    "insulated": {**BASE, "insulation": 1, "shutdown_time": 6.0},
    "inhibited": {**BASE, "chemical_injection": 250.0},
    "zero_duration": {**BASE, "shutdown_time": 0.0},
}


@pytest.fixture(scope="module")
def legacy(tmp_path_factory):
    # The original module creates reports/ on import. Redirect CWD, suppress pyc,
    # and use its structural artifact paths so the source remains read-only.
    import os
    import sys
    old_cwd, old_flag = Path.cwd(), sys.dont_write_bytecode
    os.chdir(tmp_path_factory.mktemp("legacy-run"))
    sys.dont_write_bytecode = True
    try:
        spec = importlib.util.spec_from_file_location("legacy_baseline", SOURCE / "app/main.py")
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        assert module.scaler is not None and module.clf is not None and module.reg is not None
        yield module
    finally:
        os.chdir(old_cwd)
        sys.dont_write_bytecode = old_flag


@pytest.fixture(scope="module")
def models():
    return load_models(ROOT / "models")


@pytest.mark.parametrize("name", CASES)
def test_original_and_migrated_predictions_and_preprocessing(name, legacy, models):
    values = CASES[name]
    original = legacy.predict(legacy.InputData(**values))
    assert isinstance(original, dict), "Original model did not return a prediction"
    migrated = predict(InputData(**values).model_dump(), models)
    assert migrated == original
    # Stored fixture was captured independently from the original endpoint.
    baseline = json.loads((ROOT / "tests/fixtures/baselines.json").read_text(encoding="utf-8"))
    assert migrated == baseline[name]
    trace = simulate_shutdown_restart(values)
    assert trace == legacy.simulate_shutdown_restart(values)
    actual_features = compute_features(values, trace)
    expected_features = legacy.compute_features(values, trace)
    for key in actual_features:
        assert actual_features[key] == expected_features[key]


def test_extracted_scientific_functions_are_identical():
    original = ast.parse((SOURCE / "app/main.py").read_text(encoding="utf-8"))
    migrated = ast.parse((ROOT / "faip_inference/prediction.py").read_text(encoding="utf-8"))
    for name in ["simulate_shutdown_restart", "compute_features", "generate_intelligence"]:
        old = next(n for n in original.body if isinstance(n, ast.FunctionDef) and n.name == name)
        new = next(n for n in migrated.body if isinstance(n, ast.FunctionDef) and n.name == name)
        assert ast.dump(old, include_attributes=False) == ast.dump(new, include_attributes=False)
    old_predict = next(n for n in original.body if isinstance(n, ast.FunctionDef) and n.name == "predict")
    new_predict = next(n for n in migrated.body if isinstance(n, ast.FunctionDef) and n.name == "predict")
    assert [ast.dump(n) for n in old_predict.body[0].body[2:]] == [ast.dump(n) for n in new_predict.body[1:]]


def test_original_source_unchanged_except_allowlisted_report_compatibility_patch():
    inventory = json.loads((ROOT.parents[1] / "docs/model-source-inventory.json").read_text(encoding="utf-8"))
    overrides = inventory.get("reportOnlyHashOverrides", {})
    for row in inventory["files"]:
        path = SOURCE / row["path"]
        expected = overrides.get(row["path"], row["sha256"])
        assert hashlib.sha256(path.read_bytes()).hexdigest() == expected
    # The manifest keeps the original model source identity; only the documented
    # report adapter and its ReportLab runtime pin changed.
    manifest = json.loads((ROOT / "model-manifest.json").read_text(encoding="utf-8"))
    main_row = next(row for row in inventory["files"] if row["path"] == "app/main.py")
    assert manifest["sourceMainSha256"] == main_row["sha256"]


def test_legacy_report_endpoint_passes_transient_and_omits_recommendations(legacy, monkeypatch):
    calls = []
    original = legacy.generate_intelligence

    def capture(values):
        calls.append(values)
        result = original(values)
        result["recommendations"] = ["DO_NOT_EXPORT_UNAPPROVED_RECOMMENDATION"]
        return result

    monkeypatch.setattr(legacy, "generate_intelligence", capture)
    with TestClient(legacy.app) as client:
        response = client.post("/report", json=BASE)
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("application/pdf")
    assert response.content.startswith(b"%PDF-")
    assert calls and "transient" in calls[0]
    assert b"DO_NOT_EXPORT_UNAPPROVED_RECOMMENDATION" not in response.content
    report_text = "\n".join(page.extract_text() or "" for page in PdfReader(BytesIO(response.content)).pages)
    assert "INTERNAL MODEL OUTPUT ONLY" in report_text
    assert "DO_NOT_EXPORT_UNAPPROVED_RECOMMENDATION" not in report_text
    assert "Unapproved / unresolved" in report_text


def test_reportlab_runtime_is_pinned_for_the_legacy_report_endpoint():
    requirements = (SOURCE / "requirements.txt").read_text(encoding="utf-8")
    assert "reportlab==5.1.0" in requirements


def test_artifact_integrity_before_loading(tmp_path):
    (tmp_path / "scaler.joblib").write_bytes(b"corrupt")
    with pytest.raises(ValueError, match="integrity"):
        load_models(tmp_path)


def test_real_api_prediction_authentication_and_no_cors():
    with TestClient(create_app(Settings(ROOT / "models", TOKEN))) as client:
        assert client.get("/health").status_code == 200
        assert client.get("/ready").status_code == 401
        headers = {"Authorization": "Bearer " + TOKEN}
        assert client.get("/ready", headers=headers).json()["modelVersion"] == MODEL_VERSION
        assert client.post("/predict", json=BASE).status_code == 401
        assert client.post("/predict", json=BASE, headers={"Authorization": "Bearer wrong"}).status_code == 401
        response = client.post("/predict", json=BASE, headers={**headers, "Origin": "https://browser.example"})
        assert response.status_code == 200
        assert response.json()["prediction"] == json.loads((ROOT / "tests/fixtures/baselines.json").read_text(encoding="utf-8"))["baseline"]
        assert "access-control-allow-origin" not in response.headers
        assert client.get("/docs").status_code == 404


@pytest.mark.parametrize("change", [{"T_inlet": "40"}, {"insulation": 1.5}, {"unexpected": 1}, {"CO2": None}])
def test_invalid_inputs_are_safe(change):
    with TestClient(create_app(Settings(ROOT / "models", TOKEN))) as client:
        response = client.post("/predict", json={**BASE, **change}, headers={"Authorization": "Bearer " + TOKEN})
        assert response.status_code == 422
        assert "input" not in response.json().get("fields", [{}])[0]


def test_missing_field_and_nonfinite():
    values = {**BASE}
    del values["Q_water"]
    with pytest.raises(ValueError):
        InputData(**values)
    with pytest.raises(ValueError):
        InputData(**{**BASE, "T_inlet": np.inf})


def test_missing_models_fail_readiness_without_paths(tmp_path):
    with TestClient(create_app(Settings(tmp_path, TOKEN))) as client:
        headers = {"Authorization": "Bearer " + TOKEN}
        assert client.get("/health").status_code == 200
        assert client.get("/ready", headers=headers).status_code == 503
        response = client.post("/predict", json=BASE, headers=headers)
        assert response.status_code == 503
        assert str(tmp_path) not in response.text


def test_missing_service_secret_fails_startup(monkeypatch):
    monkeypatch.delenv("INFERENCE_SERVICE_TOKEN", raising=False)
    with pytest.raises(ValueError, match="INFERENCE_SERVICE_TOKEN"):
        with TestClient(create_app()):
            pass
