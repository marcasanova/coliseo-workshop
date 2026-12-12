import json

import numpy as np
import pytest

import coliseo_ayuda as ca
import recorrer
from datos_prueba import con_etiqueta, filas_limpias


@pytest.fixture(autouse=True)
def estado_limpio():
    ca.reiniciar_estado()


@pytest.fixture(scope="module")
def datos():
    df = con_etiqueta(filas_limpias(800, semilla=2))
    X = ca.preparar_entradas(df)
    return X.iloc[:600], df["accion_ganadora"].iloc[:600], X.iloc[600:]


def entrenado(datos, algoritmo, **parametros):
    X, y, _ = datos
    return ca.entrenar(algoritmo, X, y, **parametros)


@pytest.mark.parametrize("algoritmo,parametros", [
    ("arbol", {"max_depth": 6}),
    ("bosque", {"max_depth": 5, "n_estimators": 7}),
    ("boosting", {"max_depth": 3, "n_estimators": 8}),
])
def test_el_json_da_las_mismas_probabilidades_que_scikit_learn(datos, algoritmo, parametros):
    modelo = entrenado(datos, algoritmo, **parametros)
    exportado = ca.exportar_modelo(modelo, "prueba")
    _, _, X_test = datos

    # Las de scikit-learn, reordenadas al orden del contrato (atacar, fuerte, defender)
    orden = [list(modelo.classes_).index(c) for c in ca.CLASES]
    esperadas = modelo.predict_proba(X_test)[:, orden]
    obtenidas = np.array([recorrer.probabilidades(exportado, x) for x in X_test.to_numpy()])

    assert np.abs(obtenidas - esperadas).max() < 1e-9
    # Que el test no sea trivial: las filas no dan todas lo mismo
    assert len({tuple(np.round(p, 6)) for p in esperadas}) > 5


@pytest.mark.parametrize("algoritmo", ["arbol", "bosque", "boosting"])
def test_cumple_el_contrato(datos, algoritmo):
    modelo = entrenado(datos, algoritmo, max_depth=3, n_estimators=4)
    exportado = ca.exportar_modelo(modelo, "mi-modelo")

    assert exportado["formato"] == "coliseo-modelo/1"
    assert exportado["nombre"] == "mi-modelo"
    assert exportado["algoritmo"] == algoritmo
    assert exportado["columnas"] == ca.COLUMNAS
    assert exportado["clases"] == ["atacar", "fuerte", "defender"]
    assert (exportado["boosting"] is None) == (algoritmo != "boosting")
    for arbol in exportado["arboles"]:
        n = len(arbol["feature"])
        assert all(len(arbol[k]) == n for k in ("umbral", "izq", "der", "valor"))
        for f, i, d in zip(arbol["feature"], arbol["izq"], arbol["der"]):
            assert (f == -1) == (i == -1) == (d == -1)
    # Se puede convertir a JSON tal cual (sin tipos de numpy)
    assert json.loads(json.dumps(exportado)) == exportado


def test_el_boosting_calcula_el_inicial_como_scikit_learn(datos):
    modelo = entrenado(datos, "boosting", max_depth=2, n_estimators=3)
    exportado = ca.exportar_modelo(modelo)
    orden = [list(modelo.classes_).index(c) for c in ca.CLASES]
    _, _, X_test = datos
    esperado = modelo._raw_predict_init(X_test.to_numpy()[:1])[0][orden]
    assert np.allclose(exportado["boosting"]["inicial"], esperado, atol=1e-12)
    assert exportado["boosting"]["tasa_aprendizaje"] == modelo.learning_rate
    assert len(exportado["arboles"]) == 3 * 3


def test_guarda_metricas_y_parametros(datos):
    modelo = entrenado(datos, "bosque", max_depth=4, n_estimators=6)
    _, _, X_test = datos
    ca.mostrar_metricas(modelo, X_test, modelo.predict(X_test))
    exportado = ca.exportar_modelo(modelo)
    assert exportado["parametros"] == {"max_depth": 4, "n_estimators": 6}
    assert exportado["metricas"]["filas_entrenamiento"] == 600
    assert exportado["metricas"]["acierto_test"] == pytest.approx(1.0)


def test_el_arbol_no_lleva_n_estimators(datos):
    exportado = ca.exportar_modelo(entrenado(datos, "arbol", max_depth=3))
    assert exportado["parametros"] == {"max_depth": 3}
    assert "acierto_test" not in exportado["metricas"]


def test_sin_entrenar_da_un_error_claro():
    from sklearn.tree import DecisionTreeClassifier
    with pytest.raises(ca.ErrorColiseo, match="entrenar"):
        ca.exportar_modelo(DecisionTreeClassifier())


def test_el_modelo_mas_grande_permitido_cabe_en_2_mb():
    """Un bosque de 50 árboles de profundidad 8 con hojas puras es lo más grande que deja la arena."""
    df = con_etiqueta(filas_limpias(20000, semilla=3))
    X = ca.preparar_entradas(df)
    modelo = ca.entrenar("bosque", X, df["accion_ganadora"], max_depth=8, n_estimators=50)
    tamano = len(ca.json_del_modelo(ca.exportar_modelo(modelo)).encode("utf-8"))
    assert tamano < ca.MAX_BYTES_MODELO, f"{tamano} bytes"
