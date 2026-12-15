from dataclasses import dataclass
from pathlib import Path
import os

ROOT = Path(__file__).resolve().parents[1]


@dataclass(frozen=True)
class Settings:
    model_dir: Path
    service_token: str

    @classmethod
    def from_env(cls):
        token = os.environ.get("INFERENCE_SERVICE_TOKEN", "")
        if len(token) < 32 or any(c.isspace() for c in token) or "REPLACE_WITH" in token:
            raise ValueError("INFERENCE_SERVICE_TOKEN requires at least 32 characters")
        return cls(Path(os.environ.get("INFERENCE_MODEL_DIR", str(ROOT / "models"))).resolve(), token)
