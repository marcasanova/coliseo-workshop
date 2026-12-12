import numpy as np
import pandas as pd
import pytest

import coliseo_ayuda as ca
from datos_prueba import filas_limpias

# Copia literal de docs/contratos.md §2. Si este test falla, alguien ha cambiado el contrato.
COLUMNAS_CONTRATO = [
    "mi_fuerza", "mi_velocidad", "mi_defensa", "mi_vida_pct",
    "rival_fuerza", "rival_velocidad", "rival_defensa", "rival_vida_pct",
    "turno", "rival_es_leon",
    "mi_arma_espada", "mi_arma_lanza", "mi_arma_hacha", "mi_arma_tridente",
    "mi_armadura_ligera", "mi_armadura_media", "mi_armadura_pesada",
    "rival_arma_espada", "rival_arma_lanza", "rival_arma_hacha", "rival_arma_tridente", "rival_arma_ninguna",
    "rival_armadura_ligera", "rival_armadura_media", "rival_armadura_pesada", "rival_armadura_ninguna",
    "rival_ult_1_atacar", "rival_ult_1_fuerte", "rival_ult_1_defender", "rival_ult_1_ninguna",
    "rival_ult_2_atacar", "rival_ult_2_fuerte", "rival_ult_2_defender", "rival_ult_2_ninguna",
    "rival_ult_3_atacar", "rival_ult_3_fuerte", "rival_ult_3_defender", "rival_ult_3_ninguna",
    "mi_ult_1_atacar", "mi_ult_1_fuerte", "mi_ult_1_defender", "mi_ult_1_ninguna",
    "mi_ult_2_atacar", "mi_ult_2_fuerte", "mi_ult_2_defender", "mi_ult_2_ninguna",
]


def test_columnas_y_clases_del_contrato():
    assert len(COLUMNAS_CONTRATO) == 46
    assert ca.COLUMNAS == COLUMNAS_CONTRATO
    assert ca.CLASES == ["atacar", "fuerte", "defender"]


def test_devuelve_las_46_columnas_en_orden_y_numericas():
    df = filas_limpias(50)
    X = ca.preparar_entradas(df)
    assert list(X.columns) == COLUMNAS_CONTRATO
    assert len(X) == len(df)
    assert (X.index == df.index).all()
    assert all(np.issubdtype(t, np.floating) for t in X.dtypes)


def test_codifica_una_fila_conocida():
    df = filas_limpias(1)
    df.loc[0, ["mi_arma", "mi_armadura", "rival_arma", "rival_armadura"]] = ["hacha", "pesada", "ninguna", "ninguna"]
    df.loc[0, ["rival_ult_1", "rival_ult_2", "rival_ult_3", "mi_ult_1", "mi_ult_2"]] = [
        "atacar", "fuerte", "ninguna", "defender", "ninguna",
    ]
    df.loc[0, ["mi_fuerza", "mi_vida_pct", "turno", "rival_es_leon"]] = [15, 37.5, 3, 1]
    fila = ca.preparar_entradas(df).iloc[0]

    assert fila["mi_fuerza"] == 15.0
    assert fila["mi_vida_pct"] == 37.5
    assert fila["turno"] == 3.0
    assert fila["rival_es_leon"] == 1.0
    assert fila[["mi_arma_espada", "mi_arma_lanza", "mi_arma_hacha", "mi_arma_tridente"]].tolist() == [0, 0, 1, 0]
    assert fila[["mi_armadura_ligera", "mi_armadura_media", "mi_armadura_pesada"]].tolist() == [0, 0, 1]
    assert fila["rival_arma_ninguna"] == 1 and fila["rival_armadura_ninguna"] == 1
    assert fila[["rival_ult_1_atacar", "rival_ult_2_fuerte", "rival_ult_3_ninguna"]].tolist() == [1, 1, 1]
    assert fila[["mi_ult_1_defender", "mi_ult_2_ninguna"]].tolist() == [1, 1]
    # Cada bloque one-hot tiene exactamente un 1
    for prefijo in ["mi_arma_", "mi_armadura_", "rival_arma_", "rival_armadura_",
                    "rival_ult_1_", "rival_ult_2_", "rival_ult_3_", "mi_ult_1_", "mi_ult_2_"]:
        bloque = [c for c in COLUMNAS_CONTRATO if c.startswith(prefijo) and not c.startswith(prefijo + "1")]
        assert fila[bloque].sum() == 1, prefijo


def test_con_datos_limpios_no_avisa(capsys):
    ca.preparar_entradas(filas_limpias(30))
    assert "⚠️" not in capsys.readouterr().out


def test_con_datos_sucios_no_falla_pero_avisa(capsys):
    df = filas_limpias(30)
    df["mi_vida_pct"] = df["mi_vida_pct"].astype(float)
    df.loc[0, "mi_arma"] = "HACHA "
    df.loc[1, "mi_armadura"] = "Media"
    df.loc[2, "mi_vida_pct"] = np.nan
    X = ca.preparar_entradas(df)

    assert X.loc[0, ["mi_arma_espada", "mi_arma_lanza", "mi_arma_hacha", "mi_arma_tridente"]].sum() == 0
    assert X.loc[1, ["mi_armadura_ligera", "mi_armadura_media", "mi_armadura_pesada"]].sum() == 0
    assert X.loc[2, "mi_vida_pct"] == ca.VALOR_VACIO
    assert not X.isna().any().any()

    salida = capsys.readouterr().out
    assert "⚠️" in salida and "3 valores raros" in salida and "sección 3" in salida


def test_no_modifica_el_dataframe_original():
    df = filas_limpias(10)
    copia = df.copy()
    ca.preparar_entradas(df)
    pd.testing.assert_frame_equal(df, copia)


def test_si_falta_una_columna_da_un_error_claro():
    df = filas_limpias(5).drop(columns=["mi_arma"])
    with pytest.raises(ca.ErrorColiseo, match="mi_arma"):
        ca.preparar_entradas(df)
