"""
Fixtures PROVISIONALES de paridad con scikit-learn para el evaluador del motor.

Entrena un árbol, un bosque y un boosting pequeños con datos inventados, los exporta en el
formato `coliseo-modelo/1` (docs/contratos.md §3) y guarda, para cada uno, el modelo,
50 entradas y las probabilidades de `predict_proba`.

Los fixtures definitivos los genera el código del notebook (`exportar_modelo`, issue #12) con
los mismos nombres de archivo; cuando existan, sustituyen a estos y este script se borra.

Uso (desde la raíz del repo, con scikit-learn instalado):

    python packages/motor/test/fixtures/generar_paridad_provisional.py

Dos cosas que el exportador tiene que cuidar y que aquí se ven:

1. scikit-learn ordena las clases alfabéticamente (atacar, defender, fuerte) y el contrato
   pide atacar, fuerte, defender: hay que reordenar las probabilidades y los árboles del boosting.
2. En el boosting, `inicial` es la predicción en bruto inicial del modelo (`_raw_predict_init`).
"""

import json
from pathlib import Path

import numpy as np
import sklearn
from sklearn.ensemble import GradientBoostingClassifier, RandomForestClassifier
from sklearn.tree import DecisionTreeClassifier

CLASES = ["atacar", "fuerte", "defender"]
CONTRA = {"atacar": "defender", "fuerte": "atacar", "defender": "fuerte"}
ARMAS = ["espada", "lanza", "hacha", "tridente"]
ARMADURAS = ["ligera", "media", "pesada"]
ACCIONES_O_NINGUNA = CLASES + ["ninguna"]

NUMERICAS = [
    "mi_fuerza", "mi_velocidad", "mi_defensa", "mi_vida_pct",
    "rival_fuerza", "rival_velocidad", "rival_defensa", "rival_vida_pct",
    "turno", "rival_es_leon",
]
GRUPOS = [
    ("mi_arma", ARMAS),
    ("mi_armadura", ARMADURAS),
    ("rival_arma", ARMAS + ["ninguna"]),
    ("rival_armadura", ARMADURAS + ["ninguna"]),
    ("rival_ult_1", ACCIONES_O_NINGUNA),
    ("rival_ult_2", ACCIONES_O_NINGUNA),
    ("rival_ult_3", ACCIONES_O_NINGUNA),
    ("mi_ult_1", ACCIONES_O_NINGUNA),
    ("mi_ult_2", ACCIONES_O_NINGUNA),
]
COLUMNAS = NUMERICAS + [f"{prefijo}_{valor}" for prefijo, valores in GRUPOS for valor in valores]
assert len(COLUMNAS) == 46


def datos_inventados(filas, rng):
    """Filas con la forma de las entradas del modelo y una etiqueta que se puede aprender."""
    X = np.zeros((filas, len(COLUMNAS)))
    y = []
    for i in range(filas):
        es_leon = rng.random() < 0.1
        numericas = [
            rng.integers(5, 25), rng.integers(2, 25), rng.integers(0, 25), rng.integers(0, 201) / 2,
            rng.integers(5, 25), rng.integers(2, 25), rng.integers(0, 25), rng.integers(0, 201) / 2,
            rng.integers(1, 41), int(es_leon),
        ]
        ultima_del_rival = rng.choice(ACCIONES_O_NINGUNA)
        textos = [
            rng.choice(ARMAS),
            rng.choice(ARMADURAS),
            "ninguna" if es_leon else rng.choice(ARMAS),
            "ninguna" if es_leon else rng.choice(ARMADURAS),
            ultima_del_rival,
            rng.choice(ACCIONES_O_NINGUNA),
            rng.choice(ACCIONES_O_NINGUNA),
            rng.choice(ACCIONES_O_NINGUNA),
            rng.choice(ACCIONES_O_NINGUNA),
        ]
        fila = list(numericas)
        for (_, valores), texto in zip(GRUPOS, textos):
            fila += [1 if valor == texto else 0 for valor in valores]
        X[i] = fila
        # El rival tiende a repetir su última acción: la etiqueta es lo que la contrarresta.
        if ultima_del_rival != "ninguna" and rng.random() < 0.6:
            y.append(CONTRA[ultima_del_rival])
        else:
            y.append(rng.choice(CLASES))
    return X, np.array(y)


def orden_de_clases(modelo):
    """Posición en `modelo.classes_` de cada clase del contrato."""
    clases = list(modelo.classes_)
    return [clases.index(clase) for clase in CLASES]


def exportar_arbol(tree, orden=None):
    """Un árbol en listas paralelas. Con `orden`, probabilidades normalizadas; sin él, un número (boosting)."""
    t = tree.tree_
    es_hoja = t.children_left == -1
    if orden is None:
        valor = [[float(v)] for v in t.value[:, 0, 0]]
    else:
        v = t.value[:, 0, :]
        v = v / v.sum(axis=1, keepdims=True)
        valor = v[:, orden].tolist()
    return {
        "feature": [-1 if hoja else int(f) for f, hoja in zip(t.feature, es_hoja)],
        "umbral": [0.0 if hoja else float(u) for u, hoja in zip(t.threshold, es_hoja)],
        "izq": [int(h) for h in t.children_left],
        "der": [int(h) for h in t.children_right],
        "valor": valor,
    }


def exportar_modelo(modelo, algoritmo, nombre, X):
    orden = orden_de_clases(modelo)
    boosting = None
    if algoritmo == "arbol":
        arboles = [exportar_arbol(modelo, orden)]
    elif algoritmo == "bosque":
        arboles = [exportar_arbol(arbol, orden) for arbol in modelo.estimators_]
    else:
        # Índice del árbol = ronda · 3 + clase, con las clases en el orden del contrato.
        arboles = [exportar_arbol(ronda[k]) for ronda in modelo.estimators_ for k in orden]
        inicial = modelo._raw_predict_init(X[:1])[0]
        boosting = {
            "tasa_aprendizaje": float(modelo.learning_rate),
            "inicial": [float(inicial[k]) for k in orden],
        }
    return {
        "formato": "coliseo-modelo/1",
        "nombre": nombre,
        "algoritmo": algoritmo,
        "columnas": COLUMNAS,
        "clases": CLASES,
        "arboles": arboles,
        "boosting": boosting,
        "metricas": {},
        "parametros": {k: v for k, v in modelo.get_params().items() if k in ("n_estimators", "max_depth")},
    }


def main():
    rng = np.random.default_rng(2026)
    X, y = datos_inventados(1500, rng)
    X_prueba, _ = datos_inventados(50, rng)
    carpeta = Path(__file__).parent

    modelos = {
        "arbol": DecisionTreeClassifier(max_depth=4, random_state=1),
        "bosque": RandomForestClassifier(n_estimators=5, max_depth=4, random_state=1),
        "boosting": GradientBoostingClassifier(n_estimators=5, max_depth=2, random_state=1),
    }
    for algoritmo, modelo in modelos.items():
        modelo.fit(X, y)
        orden = orden_de_clases(modelo)
        fixture = {
            "descripcion": "PROVISIONAL: generado por generar_paridad_provisional.py, no por el notebook.",
            "sklearn": sklearn.__version__,
            "modelo": exportar_modelo(modelo, algoritmo, f"paridad-{algoritmo}", X),
            "entradas": X_prueba.tolist(),
            "probabilidades": modelo.predict_proba(X_prueba)[:, orden].tolist(),
        }
        destino = carpeta / f"paridad-{algoritmo}.json"
        destino.write_text(json.dumps(fixture, separators=(",", ":")) + "\n", encoding="utf-8")
        print(f"{destino.name}: {len(fixture['modelo']['arboles'])} árboles, {destino.stat().st_size} bytes")


if __name__ == "__main__":
    main()
