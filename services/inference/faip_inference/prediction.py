"""Mechanically extracted from legacy app/main.py; no scientific edits."""
import numpy as np
import pandas as pd

FEATURE_COLUMNS = [
    'T_inlet', 'P_inlet', 'Q_gas', 'Q_oil', 'Q_water', 'D_pipe',
    'T_seawater', 'gas_gravity', 'oil_API', 'salinity', 'H2S', 'CO2',
    'wax_content', 'asphaltene_index', 'insulation', 'chemical_injection',
    'age_days', 'shutdown_time', 'T_eq', 'subcooling', 'T_final',
    'time_below_eq', 'growth_factor', 'water_fraction', 'inhibition_effect',
    'liquid_flow', 'gas_velocity', 'slurry_viscosity_risk'
]

def simulate_shutdown_restart(input_dict):
    T_inlet = input_dict["T_inlet"]
    T_sea = input_dict["T_seawater"]
    shutdown_time = input_dict["shutdown_time"]
    P = input_dict["P_inlet"]
    gas_gravity = input_dict["gas_gravity"]
    insulation = int(input_dict["insulation"])
    salinity = input_dict["salinity"]
    co2 = input_dict["CO2"]

    # Math Fix: Heavier gas / CO2 raise T_eq; Salinity lowers it
    T_eq_base = 13.5 * np.log(max(P, 1)) - 35.5
    gravity_bonus = 22.0 * (gas_gravity - 0.55)
    co2_bonus = 15.0 * co2
    salinity_penalty = -1.2 * salinity

    T_eq = np.clip(T_eq_base + gravity_bonus + co2_bonus + salinity_penalty, 0, 28)

    # Thermal Fix: Insulated stays warm (tau=24), Bare cools fast (tau=3.5)
    tau = 24.0 if insulation == 1 else 3.5

    time = np.linspace(0, shutdown_time, 100)
    temperature = T_sea + (T_inlet - T_sea) * np.exp(-time / tau)
    subcooling_profile = np.maximum(0, T_eq - temperature)

    return {
        "time": time.tolist(),
        "temperature_profile": temperature.tolist(),
        "hydrate_equilibrium": float(T_eq),
        "max_subcooling": float(np.max(subcooling_profile)),
        "min_temperature": float(np.min(temperature))
    }

def compute_features(input_dict, transient):
    f = input_dict.copy()

    f["T_eq"] = transient["hydrate_equilibrium"]
    f["subcooling"] = transient["max_subcooling"]
    f["T_final"] = transient["min_temperature"]

    temp_array = np.array(transient["temperature_profile"])

    # Transient feature math scaling calculations
    f["time_below_eq"] = float(np.sum(temp_array < f["T_eq"]) * (f["shutdown_time"] / 100.0))
    f["growth_factor"] = f["time_below_eq"] * f["subcooling"]
    f["water_fraction"] = f["Q_water"] / (f["Q_water"] + f["Q_oil"] + 1e-6)
    f["inhibition_effect"] = np.exp(-f["chemical_injection"] / 150.0)
    f["liquid_flow"] = f["Q_oil"] + f["Q_water"]

    D_in = f["D_pipe"] * 39.3701
    f["gas_velocity"] = f["Q_gas"] / (D_in**2 + 1e-6)

    # NEW ADVANCED SLURRY TRANSIT MECHANIC CRITICAL TO MATCH ML
    api_factor = (50.0 - f["oil_API"]) / 40.0
    solid_nucleation = 1.0 + (0.05 * f["wax_content"]) + (0.1 * f["asphaltene_index"])
    f["slurry_viscosity_risk"] = f["water_fraction"] * api_factor * solid_nucleation

    return f

def generate_intelligence(result):
    subcool = result["physics"]["max_subcooling"]
    risk = result["risk_level"]

    insights = []
    recommendations = []

    if subcool > 15:
        insights.append("Critical subcooling depth. Safe restart requires thermal management.")
    elif subcool > 5:
        insights.append("Moderate subcooling observed. Flow assurance watch recommended.")
    else:
        insights.append("Fluid core remains safely outside thermodynamic risk zone.")

    if risk == "HIGH":
        recommendations += ["Increase chemical inhibition treatment injection rate immediately.", "Shorten current planned shutdown duration window.", "Execute a highly controlled low-pressure thermal sweep restart."]
    elif risk == "MEDIUM":
        recommendations += ["Monitor baseline pressure metrics closely during pipeline startup.", "Validate continuous operational concentration of chemical injection lines."]
    else:
        recommendations.append("System operating normally. Standard cold restart procedures safe.")

    return {
        "insights": insights,
        "observations": [f"Max Subcooling: {subcool:.2f} °C", f"Duration: {result['transient']['time'][-1]:.1f} hrs"],
        "recommendations": recommendations
    }

def predict(input_dict, models):
    scaler, clf, reg = models.scaler, models.classifier, models.regressor
    transient = simulate_shutdown_restart(input_dict)
    features = compute_features(input_dict, transient)
    df = pd.DataFrame([features])
    df = df[FEATURE_COLUMNS]
    df_scaled = scaler.transform(df)
    hydrate_class = int(clf.predict(df_scaled)[0])
    hydrate_reg_score = float(reg.predict(df_scaled)[0])
    subcool = transient["max_subcooling"]
    if input_dict["Q_water"] == 0 or transient["max_subcooling"] == 0:
        risk = "LOW"
    elif hydrate_class == 2 or hydrate_reg_score > 0.55:
        risk = "HIGH"
    elif hydrate_class == 1 or hydrate_reg_score > 0.15:
        risk = "MEDIUM"
    else:
        risk = "LOW"
    alert_matrix = {
        0: "🟢 SAFE / OPERATIONAL SLURRY: No immediate action required.",
        1: "🟡 AMBER ALERT: Active crystal formation. Monitor pressures closely.",
        2: "🔴 RED CRITICAL ALERT: Immediate risk of solid blockage! Inject inhibitors."
    }
    result = {
        "classification": hydrate_class,
        "severity": round(hydrate_reg_score, 4),
        "risk_level": risk,
        "operational_status": alert_matrix[hydrate_class],
        "physics": {
            "max_subcooling": round(subcool, 2),
            "hydrate_flag": subcool > 0
        },
        "transient": transient
    }
    result.update(generate_intelligence(result))
    return result
