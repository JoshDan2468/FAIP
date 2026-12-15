from contextlib import asynccontextmanager
import secrets
from fastapi import FastAPI, Depends, Header, HTTPException
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from .config import Settings
from .loading import MODEL_VERSION, load_models
from .prediction import predict
from .schemas import InputData, PredictionResponse


def create_app(settings=None):
    @asynccontextmanager
    async def lifespan(app):
        app.state.settings = settings or Settings.from_env()
        app.state.models = None
        try:
            app.state.models = load_models(app.state.settings.model_dir)
        except Exception:
            # No artifact paths or exception contents in public responses/logs.
            pass
        yield
        app.state.models = None

    app = FastAPI(title="FAIP internal inference", lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)

    def authenticate(authorization: str | None = Header(default=None)):
        expected = "Bearer " + app.state.settings.service_token
        if not authorization or not secrets.compare_digest(authorization.encode(), expected.encode()):
            raise HTTPException(401, "Service authentication required")

    @app.exception_handler(RequestValidationError)
    async def invalid_input(request, error):
        # Pydantic's default detail echoes inputs; return locations/types only.
        return JSONResponse(status_code=422, content={"error": "Invalid model input", "fields": [{"loc": list(e["loc"]), "type": e["type"]} for e in error.errors()]})

    @app.get("/health")
    def health():
        return {"status": "ok"}

    @app.get("/ready", dependencies=[Depends(authenticate)])
    def ready():
        if app.state.models is None:
            raise HTTPException(503, "Model unavailable")
        return {"status": "ready", "modelVersion": MODEL_VERSION}

    @app.post("/predict", response_model=PredictionResponse, dependencies=[Depends(authenticate)])
    def prediction(data: InputData):
        if app.state.models is None:
            raise HTTPException(503, "Model unavailable")
        try:
            # Fail explicitly on numerical errors; never substitute synthetic outputs.
            import numpy as np
            with np.errstate(over="raise", invalid="raise", divide="raise"):
                result = predict(data.model_dump(), app.state.models)
            return PredictionResponse(modelVersion=MODEL_VERSION, prediction=result)
        except Exception:
            raise HTTPException(422, "Input could not be evaluated by this model") from None

    return app


app = create_app()
