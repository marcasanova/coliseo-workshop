import numpy as np
import pandas as pd

import coliseo_ayuda as ca
from datos_prueba import filas_limpias


def test_victorias_por_arma_cuenta_el_porcentaje_de_filas_ganadas():
    df = pd.DataFrame({
        "mi_arma": ["hacha", "hacha", "hacha", "lanza", "lanza", np.nan],
        "resultado_combate": ["victoria", "victoria", "derrota", "empate", "victoria", "victoria"],
    })
    tabla = ca.grafica_victorias_por_arma(df)
    assert list(tabla.index) == ["hacha", "lanza"]  # de más a menos
    assert tabla["hacha"] == 66.7 and tabla["lanza"] == 50.0


def test_victorias_por_arma_con_el_dataset_de_prueba_no_falla():
    tabla = ca.grafica_victorias_por_arma(filas_limpias(100))
    assert set(tabla.index) <= {"espada", "lanza", "hacha", "tridente"}
