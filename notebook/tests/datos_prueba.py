"""Filas sintéticas que cumplen el contrato del CSV (docs/contratos.md §1).

Solo para tests: no simulan combates, solo generan valores válidos.
"""

import numpy as np
import pandas as pd

ARMAS = ["espada", "lanza", "hacha", "tridente"]
ARMADURAS = ["ligera", "media", "pesada"]
ACCIONES = ["atacar", "fuerte", "defender"]
CONTRA = {"atacar": "defender", "fuerte": "atacar", "defender": "fuerte"}


def filas_limpias(n: int = 200, semilla: int = 0) -> pd.DataFrame:
    rng = np.random.default_rng(semilla)

    def elegir(opciones, tam=n):
        return rng.choice(opciones, size=tam)

    es_leon = rng.random(n) < 0.1
    turno = rng.integers(1, 41, size=n)

    def ultimas(k):
        valores = elegir(ACCIONES)
        return np.where(turno > k, valores, "ninguna")

    df = pd.DataFrame(
        {
            "id_combate": rng.integers(1, 1001, size=n),
            "turno": turno,
            "arena": elegir(["Capua", "Pompeya", "Roma", "Cartago"]),
            "fecha": [f"2026-0{m}-1{d}" for m, d in zip(rng.integers(1, 10, n), rng.integers(0, 10, n))],
            "gladiador": [f"Glad{i}" for i in rng.integers(1, 500, size=n)],
            "mi_arma": elegir(ARMAS),
            "mi_armadura": elegir(ARMADURAS),
            "mi_fuerza": rng.integers(0, 41, size=n),
            "mi_velocidad": rng.integers(0, 41, size=n),
            "mi_defensa": rng.integers(0, 41, size=n),
            "mi_vida_pct": np.round(rng.uniform(0, 100, size=n), 1),
            "rival_arma": np.where(es_leon, "ninguna", elegir(ARMAS)),
            "rival_armadura": np.where(es_leon, "ninguna", elegir(ARMADURAS)),
            "rival_fuerza": rng.integers(0, 41, size=n),
            "rival_velocidad": rng.integers(0, 41, size=n),
            "rival_defensa": rng.integers(0, 41, size=n),
            "rival_vida_pct": np.round(rng.uniform(0, 100, size=n), 1),
            "rival_es_leon": es_leon.astype(int),
            "rival_ult_1": ultimas(1),
            "rival_ult_2": ultimas(2),
            "rival_ult_3": ultimas(3),
            "mi_ult_1": ultimas(1),
            "mi_ult_2": ultimas(2),
            "mi_accion": elegir(ACCIONES),
            "accion_rival": elegir(ACCIONES),
            "resultado_combate": elegir(["victoria", "derrota", "empate"]),
        }
    )
    # Un patrón aprendible para que los modelos no sean triviales:
    # tras un Atacar del rival, el rival suele defender.
    patron = (df["rival_ult_1"] == "atacar") & (rng.random(n) < 0.7)
    df.loc[patron, "accion_rival"] = "defender"
    return df


def con_etiqueta(df: pd.DataFrame) -> pd.DataFrame:
    df = df.copy()
    df["accion_ganadora"] = df["accion_rival"].map(CONTRA)
    return df
