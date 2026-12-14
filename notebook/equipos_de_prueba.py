"""Prepara equipos de prueba para ensayar el torneo con modelos de verdad. No es para los alumnos.

    uv run python equipos_de_prueba.py ~/Desktop/codigos.txt

`codigos.txt` tiene un código de equipo por línea, copiado del panel de admin (botón «Copiar»).
Guárdalo fuera del repo: con esos códigos se entra como cada equipo.

Con cada código hace lo mismo que un equipo con el notebook de solución: limpia los datos,
entrena un modelo y lo envía a la biblioteca del equipo. Además le forja el gladiador. Cada
equipo lleva una receta distinta (`RECETAS`): algoritmo, parámetros, arma, armadura y puntos.
Si hay más códigos que recetas, se vuelve a empezar por la primera.

La web tiene que estar en la fase de entrenamiento. Por defecto es la del taller; con
`--web http://127.0.0.1:3100` se usa la local.
"""

import argparse
import sys
from dataclasses import dataclass, field
from pathlib import Path

import pandas as pd
import requests
from sklearn.model_selection import train_test_split

AQUI = Path(__file__).parent
sys.path[:0] = [str(AQUI / "ayuda"), str(AQUI / "tests")]

import coliseo_ayuda as ca  # noqa: E402
import solucion  # noqa: E402


@dataclass(frozen=True)
class Receta:
    algoritmo: str
    parametros: dict
    nombre: str
    arma: str
    armadura: str
    puntos: dict
    color1: str = "#b91c1c"
    color2: str = "#facc15"
    grito: str = field(default="¡Por Roma!")

    @property
    def nombre_del_modelo(self):
        if self.algoritmo == "arbol":
            return f"prueba-arbol-{self.parametros['max_depth']}"
        return f"prueba-{self.algoritmo}-{self.parametros['n_estimators']}x{self.parametros['max_depth']}"

    def forja(self):
        return {"nombre": self.nombre, "color1": self.color1, "color2": self.color2, "grito": self.grito,
                "arma": self.arma, "armadura": self.armadura, "puntos": dict(self.puntos)}


def _puntos(fuerza, velocidad, defensa):
    return {"fuerza": fuerza, "velocidad": velocidad, "defensa": defensa}


# Ocho equipos distintos: los tres algoritmos, modelos pequeños y grandes, las cuatro forjas
# «naturales» (docs/logica-del-juego.md §2.3), dos de ellas repetidas con otro modelo, y dos
# que mezclan estilos (Espada + Ligera y Tridente + Media).
RECETAS = [
    Receta("arbol", {"max_depth": 4}, "Crixo", "espada", "media", _puntos(2, 2, 1), "#1d4ed8", "#f8fafc"),
    Receta("arbol", {"max_depth": 8}, "Flamma", "lanza", "ligera", _puntos(0, 5, 0), "#ea580c", "#1c1917"),
    Receta("bosque", {"max_depth": 4, "n_estimators": 10}, "Priscus", "hacha", "pesada", _puntos(5, 0, 0),
           "#15803d", "#fde047"),
    Receta("bosque", {"max_depth": 6, "n_estimators": 30}, "Verus", "tridente", "pesada", _puntos(2, 0, 3),
           "#7e22ce", "#f0abfc"),
    Receta("bosque", {"max_depth": 8, "n_estimators": 50}, "Tetraites", "lanza", "ligera", _puntos(2, 2, 1),
           "#0f766e", "#99f6e4"),
    Receta("boosting", {"max_depth": 3, "n_estimators": 30}, "Carpóforo", "espada", "ligera", _puntos(3, 1, 1),
           "#be123c", "#fecdd3"),
    Receta("boosting", {"max_depth": 3, "n_estimators": 100}, "Espículo", "hacha", "pesada", _puntos(1, 1, 3),
           "#374151", "#d1d5db"),
    Receta("boosting", {"max_depth": 2, "n_estimators": 50}, "Hermes", "tridente", "media", _puntos(1, 2, 2),
           "#a16207", "#fef3c7"),
]


@dataclass
class Resultado:
    codigo: str
    equipo: str | None = None
    receta: Receta | None = None
    acierto: float | None = None
    ok: bool = False


def leer_codigos(ruta):
    """Los códigos del archivo, en mayúsculas, sin líneas vacías ni comentarios (#)."""
    lineas = Path(ruta).read_text(encoding="utf-8").splitlines()
    return [linea.strip().upper() for linea in lineas if linea.strip() and not linea.strip().startswith("#")]


def _mensaje(respuesta):
    try:
        return respuesta.json().get("mensaje", f"(código {respuesta.status_code})")
    except ValueError:
        return f"❌ La web ha respondido algo raro (código {respuesta.status_code})."


def _entrar(url_web, codigo, resultado):
    """Abre la sesión del equipo, como al entrar en la web con el código. None si no se puede."""
    sesion = requests.Session()
    respuesta = sesion.post(f"{url_web}/api/sesion", json={"codigo": codigo}, timeout=30)
    print(f"  {codigo}: {_mensaje(respuesta)}")
    if respuesta.status_code != 200:
        return None
    resultado.equipo = respuesta.json().get("equipo")
    return sesion


def _preparar_equipo(url_web, sesion, resultado, receta, separados):
    X_train, X_test, y_train, y_test = separados
    resultado.receta = receta
    print(f"\n— {resultado.equipo} ({resultado.codigo}): {receta.nombre}, {receta.arma} + {receta.armadura}, "
          f"{ca.NOMBRE_ALGORITMO[receta.algoritmo]} {receta.parametros}")

    respuesta = sesion.put(f"{url_web}/api/equipo/forja", json=receta.forja(), timeout=30)
    print(f"  {_mensaje(respuesta)}")
    if respuesta.status_code != 200:
        return

    modelo = ca.entrenar(receta.algoritmo, X_train, y_train, **receta.parametros)
    resultado.acierto = float((modelo.predict(X_test) == y_test.to_numpy()).mean())
    modelo.coliseo_["acierto_test"] = resultado.acierto
    cuerpo = ca.json_del_modelo(ca.exportar_modelo(modelo, receta.nombre_del_modelo))
    respuesta = requests.post(f"{url_web}/api/v1/modelos", data=cuerpo.encode("utf-8"), timeout=120,
                              headers={"X-Codigo-Equipo": resultado.codigo, "Content-Type": "application/json"})
    print(f"  {_mensaje(respuesta)}")
    resultado.ok = respuesta.status_code == 201


def preparar(codigos, url_web, df, recetas=RECETAS):
    """Prepara un equipo por código. Sigue con los demás si uno falla. Devuelve un Resultado por código."""
    url_web = url_web.rstrip("/")
    resultados = [Resultado(codigo) for codigo in codigos]

    # Primero se comprueban todos los códigos: un código mal copiado se ve antes de entrenar.
    print("Comprobando los códigos…")
    sesiones = {}
    for resultado in resultados:
        try:
            sesiones[resultado.codigo] = _entrar(url_web, resultado.codigo, resultado)
        except requests.RequestException as error:
            print(f"  {resultado.codigo}: ❌ No he podido hablar con la web: {error}")

    # Los datos, limpios y separados como en el notebook de solución.
    X, y = ca.preparar_entradas(df), df["accion_ganadora"]
    separados = train_test_split(X, y, test_size=0.2, random_state=42, stratify=y)

    validos = [resultado for resultado in resultados if sesiones.get(resultado.codigo)]
    for indice, resultado in enumerate(validos):
        try:
            _preparar_equipo(url_web, sesiones[resultado.codigo], resultado, recetas[indice % len(recetas)], separados)
        except requests.RequestException as error:
            print(f"  ❌ No he podido hablar con la web: {error}")
    return resultados


def _resumen(resultados):
    print("\nResumen:")
    for r in resultados:
        if r.receta is None:
            print(f"  ❌ {r.codigo}: no se ha preparado")
            continue
        acierto = f"acierto {r.acierto:.0%}" if r.acierto is not None else "sin modelo"
        estado = "✅" if r.ok else "❌"
        print(f"  {estado} {r.equipo} ({r.codigo}): «{r.receta.nombre}», {r.receta.arma} + {r.receta.armadura}, "
              f"{r.receta.nombre_del_modelo}, {acierto}")


def main(argumentos=None):
    lector = argparse.ArgumentParser(description="Prepara equipos de prueba para ensayar el torneo.")
    lector.add_argument("codigos", help="archivo con un código de equipo por línea")
    lector.add_argument("--web", default=ca.URL_WEB, help=f"dirección de la web (por defecto {ca.URL_WEB})")
    lector.add_argument("--si", action="store_true", help="no preguntar antes de empezar")
    opciones = lector.parse_args(argumentos)

    codigos = leer_codigos(opciones.codigos)
    if not codigos:
        sys.exit("❌ El archivo no tiene ningún código.")
    print(f"Se van a preparar {len(codigos)} equipos en {opciones.web}: forja y un modelo cada uno.")
    if not opciones.si and input("¿Seguir? [s/N] ").strip().lower() not in {"s", "si", "sí"}:
        sys.exit("Cancelado: no se ha tocado nada.")

    resultados = preparar(codigos, opciones.web, solucion.limpiar(pd.read_csv(solucion.CSV_PUBLICO)))
    _resumen(resultados)
    if not all(r.ok for r in resultados):
        sys.exit(1)


if __name__ == "__main__":
    main()
