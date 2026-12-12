"""Recorre un modelo exportado (JSON `coliseo-modelo/1`) como lo hará la arena.

Es una implementación aparte, escrita a partir de docs/contratos.md §3 y no de
`coliseo_ayuda`, para comprobar que el exportador escribe lo que dice el contrato.
"""

import numpy as np


def hoja(arbol: dict, x) -> list[float]:
    nodo = 0
    while arbol["feature"][nodo] != -1:
        if x[arbol["feature"][nodo]] <= arbol["umbral"][nodo]:
            nodo = arbol["izq"][nodo]
        else:
            nodo = arbol["der"][nodo]
    return arbol["valor"][nodo]


def probabilidades(modelo: dict, x) -> list[float]:
    """Probabilidades de las clases en el orden de `modelo["clases"]`."""
    if modelo["algoritmo"] in ("arbol", "bosque"):
        hojas = np.array([hoja(arbol, x) for arbol in modelo["arboles"]])
        return hojas.mean(axis=0).tolist()

    tasa = modelo["boosting"]["tasa_aprendizaje"]
    raw = np.array(modelo["boosting"]["inicial"], dtype=float)
    for i, arbol in enumerate(modelo["arboles"]):
        raw[i % 3] += tasa * hoja(arbol, x)[0]
    e = np.exp(raw - raw.max())
    return (e / e.sum()).tolist()
