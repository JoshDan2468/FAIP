"""Explicit baseline capture from the preserved original, never the migrated predictor.

Run only when intentionally reviewing a baseline; ordinary tests never rewrite it.
"""
import importlib.util
import json
import os
from pathlib import Path
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT.parents[1] / "apps/api/flowassurance_modelv2_1-main/app/main.py"
base = json.loads((ROOT / "tests/fixtures/input.json").read_text())
cases = {
    "baseline": base,
    "dry": {**base, "Q_water": 0.0},
    "warm": {**base, "T_seawater": 35.0, "T_inlet": 60.0},
    "insulated": {**base, "insulation": 1, "shutdown_time": 6.0},
    "inhibited": {**base, "chemical_injection": 250.0},
    "zero_duration": {**base, "shutdown_time": 0.0},
}
sys.dont_write_bytecode = True
old_cwd = Path.cwd()
with tempfile.TemporaryDirectory(prefix="faip-original-baseline-") as working:
    try:
        os.chdir(working)
        spec = importlib.util.spec_from_file_location("legacy_capture", SOURCE)
        legacy = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(legacy)
        if any(m is None for m in [legacy.scaler, legacy.clf, legacy.reg]):
            raise RuntimeError("Original model loading failed")
        results = {name: legacy.predict(legacy.InputData(**values)) for name, values in cases.items()}
        if not all(isinstance(value, dict) for value in results.values()):
            raise RuntimeError("Original prediction failed; no fixture written")
        (ROOT / "tests/fixtures/baselines.json").write_text(json.dumps(results, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print("Captured", len(results), "original predictions")
    finally:
        os.chdir(old_cwd)
