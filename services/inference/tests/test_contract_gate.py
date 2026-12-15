"""Cross-language transport checks; these establish no engineering envelope."""
import json
import subprocess
from pathlib import Path
import pytest
from faip_inference.config import ROOT
from faip_inference.loading import MODEL_VERSION
from faip_inference.prediction import FEATURE_COLUMNS
from faip_inference.schemas import InputData, PredictionResponse

BASE = json.loads((ROOT / "tests/fixtures/input.json").read_text())


def node_contract(inputs, outputs=None):
    script = """
import {readFileSync} from 'node:fs';
import {inferenceInputSchema,inferenceResponseSchema} from './packages/contracts/src/schemas/inference.ts';
const values=JSON.parse(readFileSync(0,'utf8'));
console.log(JSON.stringify({fields:Object.keys(inferenceInputSchema.shape), inputs:values.inputs.map(input=>({accepted:inferenceInputSchema.safeParse(input).success,wire:JSON.stringify(input)})),outputs:(values.outputs??[]).map(output=>inferenceResponseSchema.safeParse(output).success)}));
"""
    result = subprocess.run(
        ["node", "--import", "tsx", "--input-type=module", "-e", script],
        cwd=ROOT.parents[1], input=json.dumps({"inputs": inputs, "outputs": outputs or []}),
        capture_output=True, text=True, encoding="utf-8", timeout=30,
    )
    assert result.returncode == 0, "Node contract checker failed"
    return json.loads(result.stdout)


def python_accepts(value):
    try:
        InputData.model_validate(value)
        return True
    except ValueError:
        return False


def test_every_required_field_rejects_missing_null_boolean_and_string_in_both_languages():
    cases = []
    for field in BASE:
        missing = {key: value for key, value in BASE.items() if key != field}
        cases.append(missing)
        cases.extend({**BASE, field: invalid} for invalid in [None, True, "40"])
    cases.extend([{**BASE, "extra": 1}, {**BASE, "insulation": 0.5}])
    checked = node_contract(cases)
    assert checked["fields"] == list(InputData.model_fields) == FEATURE_COLUMNS[:18]
    assert len(cases) == 74
    for original, result in zip(cases, checked["inputs"], strict=True):
        assert result["accepted"] is False
        assert python_accepts(json.loads(result["wire"])) is False


def test_node_serialized_common_numeric_contract_is_accepted_without_unit_conversion():
    # Values outside any approved physical envelope are transport probes only.
    cases = [BASE, {**BASE, "insulation": 1.0}, {**BASE, "insulation": -1},
             {**BASE, "insulation": 65}, {**BASE, "insulation": 9007199254740991},
             {**BASE, "P_inlet": -1.0}, {**BASE, "shutdown_time": 0.0}]
    for original, result in zip(cases, node_contract(cases)["inputs"], strict=True):
        assert result["accepted"] is True
        decoded = InputData.model_validate(json.loads(result["wire"])).model_dump()
        assert decoded == original


def test_documents_direct_python_integer_superset_without_changing_validation():
    # Known boundary gap: Node rejects unsafe integers; direct Python accepts them.
    values = {**BASE, "insulation": 9007199254740992}
    assert node_contract([values])["inputs"][0]["accepted"] is False
    assert python_accepts(values) is True
    # JS serializes numeric 1 as 1; a direct Python float is stricter than that wire.
    assert python_accepts({**BASE, "insulation": 1.0}) is False


def test_all_captured_outputs_share_actual_shapes_and_artifact_metadata():
    baselines = json.loads((ROOT / "tests/fixtures/baselines.json").read_text(encoding="utf-8"))
    outputs = [{"modelVersion": MODEL_VERSION, "prediction": value} for value in baselines.values()]
    assert node_contract([], outputs)["outputs"] == [True] * 6
    for output in outputs:
        validated = PredictionResponse.model_validate(output).model_dump()
        assert validated == output
        assert len(validated["prediction"]["transient"]["time"]) == 100


@pytest.mark.parametrize("value", [float("inf"), float("-inf"), float("nan")])
def test_nonfinite_transport_values_are_rejected_for_every_float_field(value):
    for field in BASE:
        if field != "insulation":
            assert python_accepts({**BASE, field: value}) is False
