"""Genera los fixtures de paridad del motor con el código de ayuda del notebook (docs/calidad.md §2).

    uv run python generar_paridad.py

Escribe en packages/motor/test/fixtures/:
- paridad-arbol.json, paridad-bosque.json, paridad-boosting.json: un modelo pequeño entrenado
  con los datos limpios del taller, exportado con exportar_modelo(), 50 entradas y lo que da
  predict_proba para ellas. El motor tiene que dar lo mismo con predecir().
- paridad-entradas.json: 50 filas limpias del CSV y lo que da preparar_entradas() para ellas.
  El motor tiene que dar lo mismo con entradasDeFila().
"""

import json
import sys
from pathlib import Path

import pandas as pd
import sklearn

AQUI = Path(__file__).parent
sys.path[:0] = [str(AQUI / "ayuda"), str(AQUI / "tests")]

import coliseo_ayuda as ca  # noqa: E402
import solucion  # noqa: E402

DESTINO = AQUI.parent / "packages" / "motor" / "test" / "fixtures"
DESCRIPCION = "Generado por notebook/generar_paridad.py con los datos limpios del taller. No se edita a mano."
MODELOS = {
    "arbol": {"max_depth": 6},
    "bosque": {"max_depth": 5, "n_estimators": 5},
    "boosting": {"max_depth": 3, "n_estimators": 8},
}


def filas_de_prueba(df):
    """50 filas variadas: 40 al azar, 5 contra el león y 5 del primer turno (con «ninguna»)."""
    leon = df[df["rival_es_leon"] == 1].sample(5, random_state=1)
    primer_turno = df[(df["turno"] == 1) & (df["rival_es_leon"] == 0)].sample(5, random_state=2)
    resto = df.drop(leon.index.union(primer_turno.index)).sample(40, random_state=3)
    return pd.concat([resto, leon, primer_turno])


def escribir(nombre, contenido):
    destino = DESTINO / nombre
    destino.write_text(json.dumps(contenido, separators=(",", ":"), ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"✅ {destino.relative_to(AQUI.parent)} ({destino.stat().st_size // 1024} KB)")


def main():
    df = solucion.datos_limpios()
    X, y = ca.preparar_entradas(df), df["accion_ganadora"]
    prueba = filas_de_prueba(df)
    X_prueba = ca.preparar_entradas(prueba)

    columnas_csv = [c for c in df.columns if c != "accion_ganadora"]
    escribir("paridad-entradas.json", {
        "descripcion": DESCRIPCION,
        # Como las lee el servidor de un CSV: todo texto.
        "filas": [{c: str(v) for c, v in fila.items()} for fila in prueba[columnas_csv].to_dict("records")],
        "entradas": X_prueba.to_numpy().tolist(),
    })

    for algoritmo, parametros in MODELOS.items():
        modelo = ca.crear_modelo(algoritmo, **parametros)
        modelo.fit(X, y.to_numpy())
        orden = [list(modelo.classes_).index(c) for c in ca.CLASES]
        escribir(f"paridad-{algoritmo}.json", {
            "descripcion": DESCRIPCION,
            "sklearn": sklearn.__version__,
            "modelo": ca.exportar_modelo(modelo, f"paridad-{algoritmo}"),
            "entradas": X_prueba.to_numpy().tolist(),
            "probabilidades": modelo.predict_proba(X_prueba)[:, orden].tolist(),
        })


if __name__ == "__main__":
    main()
