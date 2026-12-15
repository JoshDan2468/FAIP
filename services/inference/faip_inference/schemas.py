from typing import Literal
from pydantic import BaseModel, ConfigDict, FiniteFloat, Field


class InputData(BaseModel):
    # Transport checks, not a scientifically validated operating envelope.
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)
    T_inlet: FiniteFloat
    P_inlet: FiniteFloat
    Q_gas: FiniteFloat
    Q_oil: FiniteFloat
    Q_water: FiniteFloat
    D_pipe: FiniteFloat
    T_seawater: FiniteFloat
    gas_gravity: FiniteFloat
    oil_API: FiniteFloat
    salinity: FiniteFloat
    H2S: FiniteFloat
    CO2: FiniteFloat
    wax_content: FiniteFloat
    asphaltene_index: FiniteFloat
    insulation: int
    chemical_injection: FiniteFloat
    age_days: FiniteFloat
    shutdown_time: FiniteFloat


class Physics(BaseModel):
    max_subcooling: FiniteFloat
    hydrate_flag: bool


class Transient(BaseModel):
    time: list[FiniteFloat] = Field(min_length=100, max_length=100)
    temperature_profile: list[FiniteFloat] = Field(min_length=100, max_length=100)
    hydrate_equilibrium: FiniteFloat
    max_subcooling: FiniteFloat
    min_temperature: FiniteFloat


class Prediction(BaseModel):
    classification: Literal[0, 1, 2]
    severity: FiniteFloat
    risk_level: Literal["LOW", "MEDIUM", "HIGH"]
    operational_status: str
    physics: Physics
    transient: Transient
    insights: list[str]
    observations: list[str]
    recommendations: list[str]


class PredictionResponse(BaseModel):
    modelVersion: str
    prediction: Prediction
