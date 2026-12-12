"""La limpieza del notebook de solución, en una función, para los tests y los scripts.

Tiene que hacer lo mismo que las celdas de la sección 3 de construir.py (lo comprueba
test_notebook.py, que ejecuta el notebook de verdad).
"""

from pathlib import Path

import pandas as pd

import coliseo_ayuda as ca

CSV_PUBLICO = Path(__file__).resolve().parents[2] / "apps" / "web" / "public" / "datos" / "combates_coliseo.csv"


def limpiar(df):
    df = df.copy()
    for columna in ["mi_arma", "rival_arma", "mi_armadura", "rival_armadura"]:
        df[columna] = df[columna].str.strip().str.lower()
    df = df.drop_duplicates()
    for columna in ["mi_vida_pct", "rival_vida_pct", "rival_velocidad"]:
        df[columna] = df[columna].fillna(df[columna].median())
    df = df.dropna(subset=["accion_rival"])
    df = df[df["mi_vida_pct"].between(0, 100)]
    df = df[df["mi_fuerza"].between(0, 40)]
    df["accion_ganadora"] = df["accion_rival"].map(ca.CONTRA)
    return df


def datos_limpios():
    return limpiar(pd.read_csv(CSV_PUBLICO))
