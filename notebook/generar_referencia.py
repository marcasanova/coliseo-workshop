"""Genera el modelo de los profes, con el que juega el bot difícil del sparring (docs/motor.md §5).

    uv run python generar_referencia.py

Se entrena como en el notebook de solución: datos limpios del CSV publicado, 80 % para
entrenar (random_state=42) y exportar_modelo(). Escribe en apps/web/src/servidor/:
- modelo-de-referencia.json: el boosting más grande que permiten los límites (100 árboles
  de profundidad 3). Es el modelo del bot difícil.
- equilibrio/alumno-arbol.json y equilibrio/alumno-bosque.json: dos modelos como los que
  harán los alumnos, para el test que comprueba que los bots van de más fácil a más difícil.
"""

import json
import sys
from pathlib import Path

import pandas as pd
from sklearn.model_selection import train_test_split

AQUI = Path(__file__).parent
sys.path[:0] = [str(AQUI / "ayuda"), str(AQUI / "tests")]

import coliseo_ayuda as ca  # noqa: E402
import solucion  # noqa: E402

DESTINO = AQUI.parent / "apps" / "web" / "src" / "servidor"
MODELOS = {
    "modelo-de-referencia.json": ("modelo-de-los-profes", "boosting", {"max_depth": 3, "n_estimators": 100}),
    "equilibrio/alumno-arbol.json": ("alumno-arbol", "arbol", {"max_depth": 8}),
    "equilibrio/alumno-bosque.json": ("alumno-bosque", "bosque", {"max_depth": 4, "n_estimators": 10}),
}


def main():
    df = solucion.limpiar(pd.read_csv(solucion.CSV_PUBLICO))
    X, y = ca.preparar_entradas(df), df["accion_ganadora"]
    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42, stratify=y)
    for archivo, (nombre, algoritmo, parametros) in MODELOS.items():
        modelo = ca.crear_modelo(algoritmo, **parametros)
        modelo.fit(X_train, y_train.to_numpy())
        acierto = (modelo.predict(X_test) == y_test).mean()
        modelo.coliseo_ = {"acierto_test": acierto, "filas_entrenamiento": len(X_train)}  # sus métricas
        ruta = DESTINO / archivo
        ruta.parent.mkdir(exist_ok=True)
        ruta.write_text(json.dumps(ca.exportar_modelo(modelo, nombre), separators=(",", ":")) + "\n")
        print(f"{ruta.relative_to(AQUI.parent)}: {nombre}, acierto en test {acierto:.1%}, {ruta.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
