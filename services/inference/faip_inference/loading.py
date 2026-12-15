from dataclasses import dataclass
import hashlib
import json
import warnings
import joblib
from sklearn.exceptions import InconsistentVersionWarning
from .config import ROOT
from .prediction import FEATURE_COLUMNS

MANIFEST = json.loads((ROOT / "model-manifest.json").read_text(encoding="utf-8"))
MODEL_VERSION = MANIFEST["modelVersion"]


@dataclass(frozen=True)
class Models:
    scaler: object
    classifier: object
    regressor: object


def load_models(directory):
    # Load only operator-provisioned artifacts. Verify ALL bytes before unpickling.
    for name, expected in MANIFEST["artifacts"].items():
        if hashlib.sha256((directory / name).read_bytes()).hexdigest() != expected:
            raise ValueError("Model artifact integrity check failed")
    with warnings.catch_warnings():
        warnings.simplefilter("error", InconsistentVersionWarning)
        values = [joblib.load(directory / name) for name in ("scaler.joblib", "classifier.joblib", "regressor.joblib")]
    models = Models(*values)
    if list(models.scaler.feature_names_in_) != FEATURE_COLUMNS:
        raise ValueError("Model feature order mismatch")
    if any(getattr(model, "n_features_in_", None) != len(FEATURE_COLUMNS) for model in values):
        raise ValueError("Model feature count mismatch")
    if list(models.classifier.classes_) != [0, 1, 2]:
        raise ValueError("Unsupported model classes")
    return models
