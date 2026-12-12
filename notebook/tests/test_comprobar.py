import numpy as np
import pandas as pd
import pytest

import coliseo_ayuda as ca
from datos_prueba import con_etiqueta, filas_limpias


@pytest.fixture(autouse=True)
def estado_limpio():
    ca.reiniciar_estado()


def ok(capsys, *args):
    """Lo que ve el alumno: ✅ si está bien, ❌ si no. La función no devuelve nada (no ensucia la celda)."""
    assert ca.comprobar(*args) is None
    salida = capsys.readouterr().out
    assert ("✅" in salida) != ("❌" in salida), salida
    return "✅" in salida, salida


# --- duplicados ---------------------------------------------------------------

def test_duplicados_ok(capsys):
    resultado, salida = ok(capsys, "duplicados", filas_limpias(20))
    assert resultado is True and "✅" in salida


def test_duplicados_mal_cuenta_las_filas(capsys):
    df = filas_limpias(20)
    df = pd.concat([df, df.iloc[:3]], ignore_index=True)
    resultado, salida = ok(capsys, "duplicados", df)
    assert resultado is False and "❌" in salida and "3" in salida and "drop_duplicates" in salida


# --- texto ----------------------------------------------------------------------

def test_texto_ok(capsys):
    assert ok(capsys, "texto", filas_limpias(20))[0] is True


@pytest.mark.parametrize("columna,valor", [
    ("mi_arma", "HACHA "), ("rival_arma", "Hacha"), ("mi_armadura", "MEDIA"), ("rival_armadura", " pesada"),
])
def test_texto_mal_nombra_la_columna(capsys, columna, valor):
    df = filas_limpias(20)
    df.loc[4, columna] = valor
    resultado, salida = ok(capsys, "texto", df)
    assert resultado is False and columna in salida and "strip" in salida


def test_texto_detecta_una_columna_cambiada_por_otra(capsys):
    """Si en el hueco ponen «mi_armadura», el rival_armadura del león deja de ser «ninguna»."""
    df = filas_limpias(200)
    df["rival_armadura"] = df["mi_armadura"]
    resultado, salida = ok(capsys, "texto", df)
    assert resultado is False and "león" in salida and "sección 1" in salida


def test_texto_si_se_estropea_una_columna_dice_como_volver_a_empezar(capsys):
    df = filas_limpias(20)
    df["rival_armadura"] = df["rival_arma"]
    resultado, salida = ok(capsys, "texto", df)
    assert resultado is False and "sección 1" in salida


def test_texto_ignora_los_vacios(capsys):
    df = filas_limpias(20)
    df.loc[0, "mi_arma"] = np.nan
    assert ok(capsys, "texto", df)[0] is True


# --- vacíos ---------------------------------------------------------------------

def test_vacios_ok(capsys):
    assert ok(capsys, "vacios", filas_limpias(20))[0] is True


def test_vacios_mal(capsys):
    df = filas_limpias(20)
    df["rival_velocidad"] = df["rival_velocidad"].astype(float)
    df.loc[[1, 2], "rival_velocidad"] = np.nan
    resultado, salida = ok(capsys, "vacios", df)
    assert resultado is False and "rival_velocidad" in salida and "2" in salida


def test_vacios_mira_accion_rival_porque_de_ahi_sale_la_etiqueta(capsys):
    df = filas_limpias(20)
    df.loc[3, "accion_rival"] = np.nan
    resultado, salida = ok(capsys, "vacios", df)
    assert resultado is False and "accion_rival" in salida


def test_vacios_no_mira_columnas_que_no_usa_el_modelo(capsys):
    df = filas_limpias(20)
    df.loc[0, "fecha"] = np.nan
    assert ok(capsys, "vacios", df)[0] is True


# --- imposibles -----------------------------------------------------------------

def test_imposibles_ok(capsys):
    assert ok(capsys, "imposibles", filas_limpias(20))[0] is True


@pytest.mark.parametrize("columna,valor", [
    ("mi_vida_pct", 250), ("mi_vida_pct", -10), ("mi_fuerza", 999), ("rival_vida_pct", 101),
])
def test_imposibles_mal(capsys, columna, valor):
    df = filas_limpias(20)
    df[columna] = df[columna].astype(float)
    df.loc[2, columna] = valor
    resultado, salida = ok(capsys, "imposibles", df)
    assert resultado is False and columna in salida


def test_imposibles_ignora_los_vacios(capsys):
    df = filas_limpias(20)
    df["mi_vida_pct"] = df["mi_vida_pct"].astype(float)
    df.loc[0, "mi_vida_pct"] = np.nan
    assert ok(capsys, "imposibles", df)[0] is True


# --- respuesta: la pregunta de la sección 3.6 (la trampa de la hacha) ---------------
# Se llama «respuesta» y no «trampa» porque el notebook nunca anuncia la trampa.

def test_respuesta_acierta(capsys):
    resultado, salida = ok(capsys, "respuesta", " B ")
    assert resultado is True and "✅" in salida and "repetidos" in salida


def test_respuesta_sin_responder(capsys):
    resultado, salida = ok(capsys, "respuesta", "_")
    assert resultado is False and "a, b, c o d" in salida


def test_respuesta_da_las_pistas_de_menos_a_mas(capsys):
    _, primera = ok(capsys, "respuesta", "a")
    _, segunda = ok(capsys, "respuesta", "c")
    _, tercera = ok(capsys, "respuesta", "d")
    assert "más filas" in primera
    assert "repetidos" in segunda and "más filas" not in segunda
    assert tercera == segunda.replace("«c»", "«d»")
    # Nunca dice la respuesta
    for salida in (primera, segunda, tercera):
        assert "«b»" not in salida


# --- etiqueta -------------------------------------------------------------------

def test_etiqueta_ok(capsys):
    assert ok(capsys, "etiqueta", con_etiqueta(filas_limpias(20)))[0] is True


def test_etiqueta_falta_la_columna(capsys):
    resultado, salida = ok(capsys, "etiqueta", filas_limpias(20))
    assert resultado is False and "accion_ganadora" in salida


def test_etiqueta_de_otra_columna(capsys):
    df = filas_limpias(20)
    df["accion_ganadora"] = df["resultado_combate"].map(ca.CONTRA)
    resultado, salida = ok(capsys, "etiqueta", df)
    assert resultado is False and "accion_rival" in salida and "les falta" not in salida


def test_etiqueta_mal_calculada(capsys):
    df = filas_limpias(20)
    df["accion_ganadora"] = df["accion_rival"]  # error típico: copiar en vez de contrarrestar
    resultado, salida = ok(capsys, "etiqueta", df)
    assert resultado is False and "❌" in salida and "CONTRA" in salida


# --- entradas -------------------------------------------------------------------

def test_entradas_ok(capsys):
    df = con_etiqueta(filas_limpias(20))
    X = ca.preparar_entradas(df)
    capsys.readouterr()
    assert ok(capsys, "entradas", X, df["accion_ganadora"])[0] is True


def test_entradas_con_valores_raros(capsys):
    df = con_etiqueta(filas_limpias(20))
    df.loc[0, "mi_arma"] = "HACHA"
    X = ca.preparar_entradas(df)
    capsys.readouterr()
    resultado, salida = ok(capsys, "entradas", X, df["accion_ganadora"])
    assert resultado is False and "sección 3" in salida


def test_entradas_con_etiquetas_vacias_manda_a_la_seccion_de_los_vacios(capsys):
    df = con_etiqueta(filas_limpias(20))
    df.loc[3, "accion_ganadora"] = np.nan
    X = ca.preparar_entradas(df)
    resultado, salida = ok(capsys, "entradas", X, df["accion_ganadora"])
    assert resultado is False and "3.4" in salida


def test_entradas_columnas_cambiadas(capsys):
    df = con_etiqueta(filas_limpias(20))
    X = ca.preparar_entradas(df).drop(columns=["turno"])
    resultado, salida = ok(capsys, "entradas", X, df["accion_ganadora"])
    assert resultado is False and "preparar_entradas" in salida


def test_entradas_y_distinto_tamano(capsys):
    df = con_etiqueta(filas_limpias(20))
    X = ca.preparar_entradas(df)
    capsys.readouterr()
    resultado, _ = ok(capsys, "entradas", X, df["accion_ganadora"].iloc[:5])
    assert resultado is False


# --- modelo ---------------------------------------------------------------------

def test_modelo_ok(capsys):
    df = con_etiqueta(filas_limpias(200))
    X = ca.preparar_entradas(df)
    modelo = ca.entrenar("arbol", X, df["accion_ganadora"], max_depth=3)
    capsys.readouterr()
    resultado, salida = ok(capsys, "modelo", modelo)
    assert resultado is True and "✅" in salida


def test_modelo_sin_entrenar(capsys):
    from sklearn.tree import DecisionTreeClassifier
    resultado, salida = ok(capsys, "modelo", DecisionTreeClassifier())
    assert resultado is False and "entrenar" in salida


# --- robustez -------------------------------------------------------------------

@pytest.mark.parametrize("args", [
    ("duplicados", None), ("texto", 42), ("etiqueta", "hola"), ("entradas", None, None),
    ("modelo", None), ("respuesta", None), ("trampa", "b"), ("paso_que_no_existe", None), ("duplicados",), (),
])
def test_nunca_lanza_errores(capsys, args):
    resultado, salida = ok(capsys, *args)
    assert resultado is False and "❌" in salida


# --- la copia para comparar (sección 3.3) ---------------------------------------

def test_la_copia_para_comparar_sobrevive_a_ejecutar_la_celda_dos_veces():
    df = pd.concat([filas_limpias(20), filas_limpias(20).iloc[:5]], ignore_index=True)
    primera = ca.copia_para_comparar(df)
    df = df.drop_duplicates()
    segunda = ca.copia_para_comparar(df)  # la celda se ejecuta otra vez
    assert len(primera) == len(segunda) == 25
    assert segunda.duplicated().sum() == 5
    assert segunda is not primera  # una copia: tocarla no cambia la guardada


def test_la_copia_para_comparar_se_renueva_si_se_recargan_los_datos():
    viejo = pd.concat([filas_limpias(20), filas_limpias(20).iloc[:5]], ignore_index=True)
    ca.copia_para_comparar(viejo)
    nuevo = pd.concat([filas_limpias(30, semilla=9), filas_limpias(30, semilla=9).iloc[:2]], ignore_index=True)
    assert len(ca.copia_para_comparar(nuevo)) == 32
