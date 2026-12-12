import pandas as pd
import pytest
from sklearn.ensemble import GradientBoostingClassifier, RandomForestClassifier
from sklearn.tree import DecisionTreeClassifier

import coliseo_ayuda as ca
from datos_prueba import con_etiqueta, filas_limpias


@pytest.fixture(autouse=True)
def estado_limpio():
    ca.reiniciar_estado()


@pytest.fixture(scope="module")
def datos():
    df = con_etiqueta(filas_limpias(600, semilla=1))
    X = ca.preparar_entradas(df)
    y = df["accion_ganadora"]
    return X.iloc[:500], y.iloc[:500], X.iloc[500:], y.iloc[500:]


@pytest.mark.parametrize("algoritmo,tipo", [
    ("arbol", DecisionTreeClassifier), ("bosque", RandomForestClassifier), ("boosting", GradientBoostingClassifier),
])
def test_entrena_los_tres_algoritmos(capsys, datos, algoritmo, tipo):
    X, y, _, _ = datos
    modelo = ca.entrenar(algoritmo, X, y, max_depth=3, n_estimators=5)
    assert isinstance(modelo, tipo)
    assert sorted(modelo.classes_) == sorted(ca.CLASES)
    assert "✅" in capsys.readouterr().out


def test_acepta_el_nombre_con_mayusculas_y_espacios(datos):
    X, y, _, _ = datos
    assert isinstance(ca.entrenar(" Bosque ", X, y, max_depth=2, n_estimators=3), RandomForestClassifier)


def test_es_reproducible(datos):
    X, y, _, _ = datos
    for algoritmo in ca.LIMITES:
        a = ca.entrenar(algoritmo, X, y, max_depth=4, n_estimators=5)
        b = ca.entrenar(algoritmo, X, y, max_depth=4, n_estimators=5)
        assert ca.exportar_modelo(a) == ca.exportar_modelo(b)


@pytest.mark.parametrize("algoritmo,parametros,esperado", [
    ("arbol", {"max_depth": 20}, {"max_depth": 8}),
    ("bosque", {"max_depth": 12, "n_estimators": 500}, {"max_depth": 8, "n_estimators": 50}),
    ("boosting", {"max_depth": 6, "n_estimators": 300}, {"max_depth": 3, "n_estimators": 100}),
])
def test_aplica_los_limites_del_contrato_y_avisa(capsys, datos, algoritmo, parametros, esperado):
    X, y, _, _ = datos
    # Para no tardar: el límite se comprueba en los parámetros, sin entrenar 500 árboles.
    modelo = ca.crear_modelo(algoritmo, **parametros)
    assert {k: modelo.get_params()[k] for k in esperado} == esperado
    assert "⚠️" in capsys.readouterr().out


def test_sin_parametros_usa_valores_razonables(datos):
    for algoritmo in ca.LIMITES:
        modelo = ca.crear_modelo(algoritmo)
        assert modelo.get_params()["max_depth"] <= ca.LIMITES[algoritmo]["max_depth"]


@pytest.mark.parametrize("parametros", [{"max_depth": 0}, {"max_depth": "seis"}, {"n_estimators": -3}])
def test_parametros_absurdos_dan_un_error_claro(datos, parametros):
    with pytest.raises(ca.ErrorColiseo, match="❌"):
        ca.crear_modelo("bosque", **parametros)


def test_algoritmo_desconocido_da_un_error_claro(datos):
    X, y, _, _ = datos
    with pytest.raises(ca.ErrorColiseo, match="arbol.*bosque.*boosting"):
        ca.entrenar("red neuronal", X, y)


def test_x_sin_preparar_da_un_error_claro(datos):
    X, y, _, _ = datos
    with pytest.raises(ca.ErrorColiseo, match="preparar_entradas"):
        ca.entrenar("arbol", X.drop(columns=["turno"]), y)


def test_x_e_y_de_distinto_tamano_dan_un_error_claro(datos):
    X, y, _, _ = datos
    with pytest.raises(ca.ErrorColiseo, match="filas"):
        ca.entrenar("arbol", X, y.iloc[:10])


def test_metricas_y_historial(capsys, datos):
    X, y, X_test, y_test = datos
    modelo = ca.entrenar("arbol", X, y, max_depth=3)
    assert ca.mostrar_metricas(modelo, X_test, y_test) is None
    salida = capsys.readouterr().out
    acierto = modelo.coliseo_["acierto_test"]

    assert 0 <= acierto <= 1
    assert "33" in salida  # el azar
    mas_comun = y_test.value_counts().idxmax()
    assert f"«{mas_comun}»" in salida  # el listón: decir siempre la más común
    for clase in ca.CLASES:
        assert clase in salida  # la matriz de confusión

    historial = ca.ver_historial()
    assert isinstance(historial, pd.DataFrame) and len(historial) == 1
    assert historial.iloc[0]["algoritmo"] == "arbol"
    assert historial.iloc[0]["acierto (%)"] == pytest.approx(round(acierto * 100, 1))


def test_dibujar_arbol_no_falla(capsys, datos):
    X, y, _, _ = datos
    for algoritmo in ca.LIMITES:
        ca.dibujar_arbol(ca.entrenar(algoritmo, X, y, max_depth=2, n_estimators=2))
