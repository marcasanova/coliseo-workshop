"""Código de ayuda del notebook del Coliseo.

Prepara las herramientas que usa el notebook: no hace falta entenderlo ni tocarlo.

Fuente: `notebook/ayuda/coliseo_ayuda.py` (docs/notebook.md §3). `construir.py` lo copia
en la primera celda del notebook. Reglas de la casa:
- Los mensajes son en castellano y empiezan con ✅, ❌, ⚠️ o ⏳. Ningún otro emoji.
- `comprobar()` nunca lanza errores: siempre escribe un mensaje.
- Cuando no se puede seguir, se lanza `ErrorColiseo`: en el notebook sale solo su mensaje,
  sin el texto en rojo de Python.
"""

import json
import os
import sys
import time
import unicodedata
import warnings

import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import requests
from sklearn.ensemble import GradientBoostingClassifier, RandomForestClassifier
from sklearn.tree import DecisionTreeClassifier, plot_tree

# --- La web del taller ---------------------------------------------------------------

URL_WEB = os.environ.get("COLISEO_URL_WEB", "https://coliseo.marccasanova.dev").rstrip("/")
URL_DATOS = os.environ.get("COLISEO_URL_DATOS", URL_WEB + "/datos/combates_coliseo.csv")

# --- El contrato (docs/contratos.md) ---------------------------------------------------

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
# Las 46 entradas del modelo, en el orden exacto que espera la arena.
COLUMNAS = NUMERICAS + [f"{columna}_{valor}" for columna, valores in GRUPOS for valor in valores]

# Valores posibles de cada columna (para encontrar los imposibles).
RANGOS = {
    "turno": (1, 40),
    "mi_fuerza": (0, 40), "mi_velocidad": (0, 40), "mi_defensa": (0, 40),
    "rival_fuerza": (0, 40), "rival_velocidad": (0, 40), "rival_defensa": (0, 40),
    "mi_vida_pct": (0, 100), "rival_vida_pct": (0, 100),
    "rival_es_leon": (0, 1),
}
# Columnas de texto que vienen mal escritas en el CSV.
TEXTO_SUCIO = ["mi_arma", "rival_arma", "mi_armadura", "rival_armadura"]
VALORES_DE_TEXTO = dict(GRUPOS) | {"accion_rival": CLASES}

# Límites de la arena para cada algoritmo, y valores por defecto si no se dicen.
LIMITES = {
    "arbol": {"max_depth": 8},
    "bosque": {"max_depth": 8, "n_estimators": 50},
    "boosting": {"max_depth": 3, "n_estimators": 100},
}
POR_DEFECTO = {
    "arbol": {"max_depth": 6},
    "bosque": {"max_depth": 6, "n_estimators": 30},
    "boosting": {"max_depth": 3, "n_estimators": 50},
}
NOMBRE_ALGORITMO = {"arbol": "Árbol de decisión", "bosque": "Random Forest", "boosting": "Gradient Boosting"}
MAX_BYTES_MODELO = 2 * 1024 * 1024
# Con este valor se sustituye un número vacío o ilegible en preparar_entradas().
VALOR_VACIO = -1.0
# Semilla fija: el mismo entrenamiento da siempre el mismo modelo.
SEMILLA = 42


class ErrorColiseo(Exception):
    """Un error con un mensaje para el alumno, en castellano."""


# --- Estado de la sesión ---------------------------------------------------------------

_estado = {}


def reiniciar_estado():
    """Olvida el equipo conectado, las pistas dadas y el historial de modelos."""
    _estado.clear()
    _estado.update(codigo=None, equipo=None, pistas_respuesta=0, historial=[], copia=None)


reiniciar_estado()


# --- Utilidades ----------------------------------------------------------------------------

def _porcentaje(x):
    return f"{x * 100:.1f} %".replace(".", ",")


def _mostrar(objeto):
    """Muestra una tabla bonita en el notebook, o como texto fuera de él."""
    try:
        from IPython import get_ipython
        from IPython.display import display
        if get_ipython() is not None:
            display(objeto)
            return
    except ImportError:
        pass
    print(objeto)


def _algoritmo(nombre):
    clave = str(nombre).strip().lower()
    clave = {"árbol": "arbol", "random forest": "bosque", "gradient boosting": "boosting"}.get(clave, clave)
    if clave not in LIMITES:
        raise ErrorColiseo(f"❌ No conozco el algoritmo «{nombre}». Elige «arbol», «bosque» o «boosting».")
    return clave


def _algoritmo_de(modelo):
    if isinstance(modelo, DecisionTreeClassifier):
        return "arbol"
    if isinstance(modelo, RandomForestClassifier):
        return "bosque"
    if isinstance(modelo, GradientBoostingClassifier):
        return "boosting"
    raise ErrorColiseo("❌ Esto no es un modelo de la arena. Pista: usa el modelo que devuelve entrenar().")


def _comprobar_entrenado(modelo):
    algoritmo = _algoritmo_de(modelo)
    if not hasattr(modelo, "classes_"):
        raise ErrorColiseo("❌ Este modelo no está entrenado. Pista: ejecuta antes la celda de entrenar().")
    if sorted(map(str, modelo.classes_)) != sorted(CLASES):
        raise ErrorColiseo("❌ El modelo tiene que aprender las tres acciones: atacar, fuerte y defender. "
                           "Pista: entrénalo con y = df['accion_ganadora'].")
    return algoritmo


def _describir(modelo):
    algoritmo = _algoritmo_de(modelo)
    parametros = modelo.get_params()
    nombre = NOMBRE_ALGORITMO[algoritmo]
    if algoritmo == "arbol":
        return f"{nombre} con profundidad máxima {parametros['max_depth']}"
    cuantos = f"{parametros['n_estimators']} {'árboles' if algoritmo == 'bosque' else 'rondas'}"
    return f"{nombre} de {cuantos} con profundidad máxima {parametros['max_depth']}"


# Variables que crea el notebook: si no existen, es que falta ejecutar una celda de arriba.
VARIABLES_DEL_NOTEBOOK = {
    "df", "df_antes", "X", "y", "X_train", "X_test", "y_train", "y_test", "modelo", "CODIGO_EQUIPO",
    "ARMA_ELEGIDA", "RESPUESTA", "ALGORITMO", "repetidas", "ganadas", "pd", "train_test_split",
}


def mensaje_para_error(error):
    """El mensaje corto para un error típico de quien empieza, o None si hay que enseñar el error entero."""
    texto = str(error)
    if isinstance(error, ErrorColiseo):
        return texto
    if isinstance(error, (NameError, KeyError, AttributeError)) and "___" in texto:
        return "❌ Falta rellenar el hueco ___ de esta celda. Escribe lo que pide el comentario de la línea y vuelve a ejecutarla."
    nombre = getattr(error, "name", None)
    if isinstance(error, NameError) and nombre:
        if nombre in VARIABLES_DEL_NOTEBOOK:
            # Lo más típico: una celda de arriba sin ejecutar, o que falló.
            return f"❌ «{nombre}» todavía no existe. Ejecuta antes las celdas de arriba, en orden."
        return f'❌ Python no conoce «{nombre}». ¿Faltan las comillas? Los textos van entre comillas, por ejemplo "hacha".'
    if isinstance(error, KeyError) and error.args and isinstance(error.args[0], str):
        return (f"❌ La tabla no tiene la columna «{error.args[0]}». Revisa cómo está escrita y ejecuta antes "
                "las celdas de arriba, en orden.")
    if isinstance(error, AttributeError) and nombre:
        return f"❌ «{nombre}» no existe. Revisa cómo está escrito: las mayúsculas, los guiones bajos y los paréntesis."
    if isinstance(error, TypeError) and "not callable" in texto:
        return "❌ Sobran unos paréntesis: revisa que no haya un () de más."
    if isinstance(error, SyntaxError):
        return "❌ Python no entiende lo que hay escrito: revisa que las comillas y los paréntesis estén cerrados."
    if isinstance(error, ValueError) and "NaN" in texto:
        return "❌ Todavía hay vacíos en los datos. Repasa la sección 3.4 (los vacíos) y vuelve a ejecutar desde allí."
    return None


def _instalar_mensajes_sin_traceback():
    """En el notebook, los errores típicos salen como un mensaje corto, sin el texto en rojo de Python.
    Los demás errores salen como siempre."""
    try:
        from IPython import get_ipython
    except ImportError:
        return
    shell = get_ipython()
    if shell is None:
        return

    def mostrar_un_mensaje(shell, tipo, valor, tb, tb_offset=None):
        # Para que los profes puedan ver el error entero con %tb.
        sys.last_type, sys.last_value, sys.last_traceback = tipo, valor, tb
        mensaje = mensaje_para_error(valor)
        if mensaje is None:
            shell.showtraceback((tipo, valor, tb), tb_offset=tb_offset)
        else:
            print(mensaje)

    shell.set_custom_exc((ErrorColiseo, NameError, KeyError, AttributeError, TypeError, ValueError, SyntaxError),
                         mostrar_un_mensaje)


_instalar_mensajes_sin_traceback()
# Que se vean las 26 columnas en df.head(), y sin avisos de pandas que asustan y no importan aquí.
pd.set_option("display.max_columns", 30)
if hasattr(pd.errors, "SettingWithCopyWarning"):
    warnings.simplefilter("ignore", pd.errors.SettingWithCopyWarning)


# --- Explorar ------------------------------------------------------------------------------

def grafica_victorias_por_arma(df):
    """% de filas en las que el gladiador acabó ganando el combate, para cada arma."""
    datos = df.dropna(subset=["mi_arma"])
    gano = datos["resultado_combate"].eq("victoria")
    tabla = (gano.groupby(datos["mi_arma"]).mean() * 100).round(1).sort_values(ascending=False)
    tabla.name = "% de victorias"

    figura, eje = plt.subplots(figsize=(7, 3.5))
    eje.bar(tabla.index.astype(str), tabla.values, color="#b5523b")
    for i, valor in enumerate(tabla.values):
        eje.text(i, valor + 1, f"{valor:.1f} %".replace(".", ","), ha="center")
    eje.set_ylim(0, max(tabla.max() + 10, 10) if len(tabla) else 10)
    eje.set_ylabel("% de victorias")
    eje.set_title("¿Con qué arma se gana más?")
    plt.tight_layout()
    plt.show()
    plt.close(figura)
    return tabla


def copia_para_comparar(df):
    """Copia de la tabla con las filas repetidas, para compararla después (sección 3.3).

    Si la celda se ejecuta otra vez, cuando ya no quedan repetidas, devuelve la copia de la
    primera vez: si no, la comparación se quedaría sin nada que enseñar.
    """
    if _estado["copia"] is None or df.duplicated().any():
        _estado["copia"] = df.copy()
    return _estado["copia"].copy()


# --- Preparar las entradas --------------------------------------------------------------

def preparar_entradas(df):
    """Convierte la tabla en las 46 columnas numéricas que entiende la arena (contratos.md §2)."""
    if not isinstance(df, pd.DataFrame):
        raise ErrorColiseo("❌ preparar_entradas() necesita la tabla de datos. Pista: preparar_entradas(df).")
    necesarias = NUMERICAS + [columna for columna, _ in GRUPOS]
    faltan = [columna for columna in necesarias if columna not in df.columns]
    if faltan:
        raise ErrorColiseo(f"❌ A la tabla le falta la columna «{faltan[0]}». ¿La has borrado sin querer? "
                           "Vuelve a cargar los datos y repite la limpieza.")

    entradas = {}
    raros = 0
    ejemplo = None
    for columna in NUMERICAS:
        numeros = pd.to_numeric(df[columna], errors="coerce").astype(float)
        minimo, maximo = RANGOS[columna]
        malos = numeros.isna() | ~numeros.between(minimo, maximo)
        if malos.any():
            raros += int(malos.sum())
            ejemplo = ejemplo or (columna, df[columna][malos].iloc[0])
        entradas[columna] = numeros.fillna(VALOR_VACIO)
    for columna, valores in GRUPOS:
        texto = df[columna]
        malos = ~texto.isin(valores)
        if malos.any():
            raros += int(malos.sum())
            ejemplo = ejemplo or (columna, texto[malos].iloc[0])
        for valor in valores:
            entradas[f"{columna}_{valor}"] = texto.isin([valor]).astype(float)

    if raros:
        columna, valor = ejemplo
        print(f"⚠️ He encontrado {raros} valores raros (vacíos, mal escritos o imposibles), por ejemplo "
              f"«{valor}» en «{columna}». El modelo aprenderá peor: vuelve a la sección 3 y repasa la limpieza.")
    return pd.DataFrame(entradas, index=df.index)[COLUMNAS]


# --- Comprobar cada paso --------------------------------------------------------------

def _tabla(df):
    if not isinstance(df, pd.DataFrame):
        raise ErrorColiseo("❌ Esto no es la tabla de datos. Pista: pásale df.")
    return df


def _comprobar_duplicados(df):
    repetidas = int(_tabla(df).duplicated().sum())
    if repetidas:
        return False, f"❌ Aún quedan {repetidas} filas repetidas. Pista: mira el método drop_duplicates()."
    return True, "✅ No queda ninguna fila repetida."


def _comprobar_texto(df):
    _tabla(df)
    for columna in TEXTO_SUCIO:
        valores = df[columna].dropna()
        malos = valores[~valores.isin(VALORES_DE_TEXTO[columna])]
        if len(malos):
            return False, (f"❌ En «{columna}» todavía hay {len(malos)} valores mal escritos, por ejemplo "
                           f"«{malos.iloc[0]}». Pista: .str.strip() quita los espacios y .str.lower() "
                           "pasa a minúsculas.\n   Si ya lo habéis arreglado y sigue saliendo, puede que hayáis puesto otra columna en el hueco: volved a cargar los datos ejecutando otra vez desde la sección 1.")
    # El león no lleva arma ni armadura («ninguna») y los gladiadores sí: si no cuadra, se ha
    # copiado una columna en otra.
    leon = pd.to_numeric(df["rival_es_leon"], errors="coerce") == 1
    for columna in ("rival_arma", "rival_armadura"):
        if (leon != df[columna].eq("ninguna")).any():
            return False, (f"❌ «{columna}» no cuadra con el león: contra el león tiene que ser «ninguna», y "
                           "contra un gladiador, no. ¿Habéis puesto otra columna en el hueco? Volved a cargar "
                           "los datos ejecutando otra vez desde la sección 1.")
    return True, "✅ Texto arreglado: cada arma y cada armadura se escribe de una sola forma."


def _comprobar_vacios(df):
    _tabla(df)
    columnas = NUMERICAS + [columna for columna, _ in GRUPOS] + ["accion_rival"]
    vacios = df[columnas].isna().sum()
    vacios = vacios[vacios > 0]
    if len(vacios):
        columna, cuantos = vacios.index[0], int(vacios.iloc[0])
        return False, (f"❌ Aún hay {cuantos} vacíos en «{columna}» (y {int(vacios.sum())} en total). "
                       "Pista: rellénalos con la mediana (fillna) o elimina esas filas (dropna).")
    return True, "✅ No queda ningún vacío en las columnas que usa el modelo."


def _comprobar_imposibles(df):
    _tabla(df)
    for columna, (minimo, maximo) in RANGOS.items():
        numeros = pd.to_numeric(df[columna], errors="coerce")
        fuera = numeros.notna() & ~numeros.between(minimo, maximo)
        if fuera.any():
            ejemplo = numeros[fuera].iloc[0]
            ejemplo = int(ejemplo) if float(ejemplo).is_integer() else ejemplo
            return False, (f"❌ En «{columna}» quedan {int(fuera.sum())} valores imposibles, por ejemplo {ejemplo}. "
                           f"Pista: quédate solo con las filas entre {minimo} y {maximo} con .between({minimo}, {maximo}).")
    return True, "✅ Todos los valores son posibles: ninguna vida pasa del 100 % ni hay fuerzas de 999."


PISTAS_RESPUESTA = [
    "Pista: ¿qué paso de la limpieza ha quitado más filas? Mirad cuántas había antes y después de cada uno.",
    "Pista: investigad los combates repetidos con la celda de abajo. ¿Con qué arma los ganaron?",
]
LECCION_RESPUESTA = (
    "✅ Muchos de los combates repetidos los había ganado un gladiador con hacha, así que sus "
    "victorias contaban doble.\n   Los datos repetidos hacen que algo parezca más frecuente o mejor de lo "
    "que es. Antes de sacar conclusiones, hay que limpiar los datos."
)


def _comprobar_respuesta(respuesta):
    letra = str(respuesta).strip().lower().strip("()")
    if letra not in ("a", "b", "c", "d"):
        return False, "❌ Escribe una sola letra entre las comillas: a, b, c o d."
    if letra == "b":
        return True, LECCION_RESPUESTA
    _estado["pistas_respuesta"] += 1
    pista = PISTAS_RESPUESTA[min(_estado["pistas_respuesta"], len(PISTAS_RESPUESTA)) - 1]
    return False, f"❌ La respuesta «{letra}» no es la buena. {pista}"


def _comprobar_etiqueta(df):
    _tabla(df)
    if "accion_ganadora" not in df.columns:
        return False, "❌ Falta la columna «accion_ganadora». Pista: créala con df['accion_rival'].map(CONTRA)."
    if df["accion_ganadora"].isna().any():
        if df["accion_rival"].isna().any():
            return False, ("❌ Hay filas sin etiqueta porque les falta «accion_rival». "
                           "Pista: en la sección 3.4 se eliminan las filas sin accion_rival.")
        return False, "❌ La etiqueta sale de la columna «accion_rival». Pista: df['accion_rival'].map(CONTRA)."
    esperada = df["accion_rival"].map(CONTRA)
    if not (df["accion_ganadora"] == esperada).all():
        return False, ("❌ La etiqueta tiene que ser la acción que GANA a la del rival, no la del rival. "
                       "Pista: df['accion_rival'].map(CONTRA).")
    return True, "✅ Etiqueta lista: para cada turno sabemos qué acción habría ganado."


def _comprobar_entradas(X, y):
    if not isinstance(X, pd.DataFrame) or list(X.columns) != COLUMNAS:
        return False, "❌ X no tiene las columnas que entiende la arena. Pista: X = preparar_entradas(df)."
    if y is None or len(X) != len(y):
        return False, "❌ X e y tienen que tener las mismas filas: las dos salen de la misma tabla df."
    if pd.Series(np.asarray(y)).isna().any():
        return False, ("❌ Hay filas sin etiqueta: faltan por quitar las filas sin accion_rival. "
                       "Repasad la sección 3.4 (los vacíos) y volved a ejecutar desde allí.")
    if not pd.Series(np.asarray(y)).isin(CLASES).all():
        return False, "❌ y tiene que ser la etiqueta. Pista: y = df['accion_ganadora']."
    raras = pd.Series(False, index=X.index)
    for columna, (minimo, maximo) in RANGOS.items():
        raras |= ~X[columna].between(minimo, maximo)
    for columna, valores in GRUPOS:
        raras |= X[[f"{columna}_{valor}" for valor in valores]].sum(axis=1) != 1
    if raras.any():
        return False, (f"❌ Hay {int(raras.sum())} filas con valores raros (vacíos, mal escritos o imposibles). "
                       "Vuelve a la sección 3 y repasa la limpieza.")
    return True, f"✅ Entradas listas: {len(X)} filas con las 46 columnas que entiende la arena."


def _comprobar_modelo(modelo):
    _comprobar_entrenado(modelo)
    return True, f"✅ Modelo entrenado: {_describir(modelo)}."


_COMPROBACIONES = {
    "duplicados": _comprobar_duplicados,
    "texto": _comprobar_texto,
    "vacios": _comprobar_vacios,
    "imposibles": _comprobar_imposibles,
    "respuesta": _comprobar_respuesta,
    "etiqueta": _comprobar_etiqueta,
    "entradas": _comprobar_entradas,
    "modelo": _comprobar_modelo,
}


def comprobar(paso=None, *datos):
    """Comprueba un paso del notebook y escribe ✅ o ❌ con una pista. Nunca lanza errores."""
    comprobacion = _COMPROBACIONES.get(str(paso).strip().lower())
    if comprobacion is None:
        print(f"❌ No conozco el paso «{paso}». Los pasos son: {', '.join(_COMPROBACIONES)}.")
        return
    try:
        _, mensaje = comprobacion(*datos)
    except ErrorColiseo as error:
        mensaje = str(error)
    except Exception:
        mensaje = ("❌ No he podido comprobarlo. ¿Has ejecutado todas las celdas de antes, en orden? "
                   "Si sigue fallando, avisad a los profes.")
    print(mensaje)


# --- Entrenar y medir -------------------------------------------------------------------

def crear_modelo(algoritmo, max_depth=None, n_estimators=None):
    """Crea el modelo sin entrenar, con los límites de la arena aplicados."""
    algoritmo = _algoritmo(algoritmo)
    parametros = dict(POR_DEFECTO[algoritmo])
    for clave, valor in (("max_depth", max_depth), ("n_estimators", n_estimators)):
        if valor is None or clave not in LIMITES[algoritmo]:
            continue
        if isinstance(valor, bool) or not isinstance(valor, (int, float, np.integer)) or valor != int(valor) or valor < 1:
            raise ErrorColiseo(f"❌ {clave} tiene que ser un número entero mayor que 0, y has puesto {valor!r}.")
        limite = LIMITES[algoritmo][clave]
        if valor > limite:
            print(f"⚠️ En la arena, un {NOMBRE_ALGORITMO[algoritmo]} puede tener como máximo "
                  f"{clave}={limite}: uso {limite}.")
            valor = limite
        parametros[clave] = int(valor)

    if algoritmo == "arbol":
        return DecisionTreeClassifier(max_depth=parametros["max_depth"], random_state=SEMILLA)
    if algoritmo == "bosque":
        return RandomForestClassifier(n_estimators=parametros["n_estimators"], max_depth=parametros["max_depth"],
                                      random_state=SEMILLA, n_jobs=-1)
    return GradientBoostingClassifier(n_estimators=parametros["n_estimators"], max_depth=parametros["max_depth"],
                                      learning_rate=0.1, random_state=SEMILLA)


def entrenar(algoritmo, X_train, y_train, max_depth=None, n_estimators=None):
    """Crea y entrena un modelo: «arbol», «bosque» o «boosting»."""
    modelo = crear_modelo(algoritmo, max_depth=max_depth, n_estimators=n_estimators)
    if not isinstance(X_train, pd.DataFrame) or list(X_train.columns) != COLUMNAS:
        raise ErrorColiseo("❌ X_train no tiene las columnas que entiende la arena. Pista: X = preparar_entradas(df).")
    if len(X_train) != len(y_train):
        raise ErrorColiseo(f"❌ X_train tiene {len(X_train)} filas e y_train {len(y_train)}: "
                           "tienen que tener las mismas filas.")
    etiquetas = pd.Series(np.asarray(y_train))
    if etiquetas.isna().any() or set(etiquetas) != set(CLASES):
        raise ErrorColiseo("❌ y_train tiene que ser la etiqueta, con las tres acciones. Pista: y = df['accion_ganadora'].")

    espera = " (el boosting tarda más: hasta un minuto)" if isinstance(modelo, GradientBoostingClassifier) else ""
    print(f"⏳ Entrenando un {_describir(modelo)} con {len(X_train)} filas{espera}…")
    inicio = time.time()
    modelo.fit(X_train, etiquetas.to_numpy())
    modelo.coliseo_ = {"filas_entrenamiento": int(len(X_train)), "acierto_test": None}
    print(f"✅ Entrenado en {time.time() - inicio:.1f} s.".replace(".", ",", 1))
    return modelo


def mostrar_metricas(modelo, X_test, y_test):
    """¿Es bueno el modelo? Acierto frente al azar y al listón, matriz de confusión e importancia."""
    _comprobar_entrenado(modelo)
    reales = np.asarray(y_test)
    predichas = modelo.predict(X_test)
    acierto = float((predichas == reales).mean())
    frecuencias = pd.Series(reales).value_counts(normalize=True)
    mas_comun, liston = frecuencias.idxmax(), float(frecuencias.max())

    print(f"Acierto en el test: {_porcentaje(acierto)}")
    print(f"   · Elegir al azar: {_porcentaje(1 / 3)}")
    print(f"   · Decir siempre «{mas_comun}», la acción que más gana: {_porcentaje(liston)}  ← el listón a superar")
    if acierto > liston + 0.02:
        print("✅ Supera el listón: el modelo ha aprendido algo.")
    else:
        print("⚠️ Todavía no supera el listón. Probad otro algoritmo u otros parámetros.")

    print("\nMatriz de confusión. Filas: lo que había que hacer. Columnas: lo que dijo el modelo.")
    matriz = pd.crosstab(pd.Series(reales, name="había que"), pd.Series(predichas, name="el modelo dijo"))
    _mostrar(matriz.reindex(index=CLASES, columns=CLASES, fill_value=0))

    importancia = pd.Series(modelo.feature_importances_, index=COLUMNAS).sort_values().tail(10)
    figura, eje = plt.subplots(figsize=(7, 4))
    eje.barh(importancia.index, importancia.values, color="#b5523b")
    eje.set_title("¿En qué se fija vuestro modelo? (las 10 columnas que más usa)")
    plt.tight_layout()
    plt.show()
    plt.close(figura)

    if not hasattr(modelo, "coliseo_"):
        modelo.coliseo_ = {"filas_entrenamiento": None, "acierto_test": None}
    modelo.coliseo_["acierto_test"] = acierto
    parametros = modelo.get_params()
    algoritmo = _algoritmo_de(modelo)
    _estado["historial"].append({
        "algoritmo": algoritmo,
        "max_depth": parametros["max_depth"],
        "n_estimators": parametros.get("n_estimators") if algoritmo != "arbol" else None,
        "acierto (%)": round(acierto * 100, 1),
    })


def ver_historial():
    """Tabla con cada modelo medido con mostrar_metricas(), para compararlos."""
    historial = pd.DataFrame(_estado["historial"], columns=["algoritmo", "max_depth", "n_estimators", "acierto (%)"])
    historial.index = range(1, len(historial) + 1)
    historial.index.name = "intento"
    return historial


def dibujar_arbol(modelo):
    """Dibuja los primeros niveles del árbol (o del primer árbol del bosque)."""
    algoritmo = _comprobar_entrenado(modelo)
    if algoritmo == "boosting":
        print("El boosting suma muchos árboles pequeños y no se entiende mirando uno solo. "
              "Para ver un árbol, entrena un «arbol» o un «bosque».")
        return
    arbol = modelo if algoritmo == "arbol" else modelo.estimators_[0]
    if algoritmo == "bosque":
        print(f"Un bosque tiene {len(modelo.estimators_)} árboles: este es el primero.")
    print("Solo se ven los 3 primeros niveles. En cada caja: la pregunta, el % de filas y qué acción gana.")
    figura, eje = plt.subplots(figsize=(18, 8))
    plot_tree(arbol, max_depth=2, feature_names=COLUMNAS, class_names=[str(c) for c in modelo.classes_],
              filled=True, impurity=False, proportion=True, rounded=True, fontsize=9, ax=eje)
    plt.show()
    plt.close(figura)


# --- Exportar y enviar a la arena ------------------------------------------------------

def _exportar_arbol(arbol, orden=None):
    """Un árbol en listas paralelas (contratos.md §3). Con `orden`, probabilidades; sin él, un número."""
    t = arbol.tree_
    es_hoja = t.children_left == -1
    if orden is None:
        valor = [[float(v)] for v in t.value[:, 0, 0]]
    else:
        v = t.value[:, 0, :]
        suma = v.sum(axis=1, keepdims=True)
        v = v / np.where(suma == 0, 1, suma)
        valor = v[:, orden].tolist()
    return {
        "feature": [-1 if hoja else int(f) for f, hoja in zip(t.feature, es_hoja)],
        "umbral": [0.0 if hoja else float(u) for u, hoja in zip(t.threshold, es_hoja)],
        "izq": [int(h) for h in t.children_left],
        "der": [int(h) for h in t.children_right],
        "valor": valor,
    }


def exportar_modelo(modelo, nombre=""):
    """Convierte el modelo al JSON que entiende la arena (`coliseo-modelo/1`)."""
    algoritmo = _comprobar_entrenado(modelo)
    # Posición en modelo.classes_ (orden alfabético) de cada clase del contrato.
    orden = [list(map(str, modelo.classes_)).index(clase) for clase in CLASES]

    boosting = None
    if algoritmo == "arbol":
        arboles = [_exportar_arbol(modelo, orden)]
    elif algoritmo == "bosque":
        arboles = [_exportar_arbol(arbol, orden) for arbol in modelo.estimators_]
    else:
        # Índice del árbol = ronda · 3 + clase, con las clases en el orden del contrato.
        arboles = [_exportar_arbol(ronda[k]) for ronda in modelo.estimators_ for k in orden]
        # El punto de partida de scikit-learn, calculado con funciones públicas:
        # lo que da el modelo para una fila, menos lo que suman sus árboles.
        fila = pd.DataFrame([np.zeros(len(COLUMNAS))], columns=COLUMNAS)
        total = modelo.decision_function(fila)[0]
        suma = np.zeros(len(CLASES))
        for ronda in modelo.estimators_:
            suma += np.array([arbol.predict(fila.to_numpy())[0] for arbol in ronda])
        inicial = total - modelo.learning_rate * suma
        boosting = {
            "tasa_aprendizaje": float(modelo.learning_rate),
            "inicial": [float(inicial[k]) for k in orden],
        }

    parametros = modelo.get_params()
    claves = ["max_depth"] if algoritmo == "arbol" else ["max_depth", "n_estimators"]
    datos = getattr(modelo, "coliseo_", {})
    metricas = {}
    if datos.get("acierto_test") is not None:
        metricas["acierto_test"] = round(float(datos["acierto_test"]), 4)
    if datos.get("filas_entrenamiento") is not None:
        metricas["filas_entrenamiento"] = int(datos["filas_entrenamiento"])
    return {
        "formato": "coliseo-modelo/1",
        "nombre": str(nombre).strip(),
        "algoritmo": algoritmo,
        "columnas": list(COLUMNAS),
        "clases": list(CLASES),
        "arboles": arboles,
        "boosting": boosting,
        "metricas": metricas,
        "parametros": {clave: int(parametros[clave]) for clave in claves},
    }


def json_del_modelo(exportado):
    return json.dumps(exportado, separators=(",", ":"), ensure_ascii=False)


def _llamar_a_la_web(metodo, ruta, codigo, cuerpo=None):
    """Llama a la API del notebook. Devuelve (código HTTP, respuesta) o None si no se pudo."""
    cabeceras = {"X-Codigo-Equipo": codigo}
    try:
        if metodo == "get":
            respuesta = requests.get(URL_WEB + ruta, headers=cabeceras, timeout=30)
        else:
            cabeceras["Content-Type"] = "application/json"
            respuesta = requests.post(URL_WEB + ruta, headers=cabeceras, data=cuerpo.encode("utf-8"), timeout=60)
    except (requests.RequestException, UnicodeError):
        print("❌ No he podido hablar con la web del taller. Comprueba la conexión y ejecuta la celda otra vez. "
              "Si sigue fallando, avisad a los profes.")
        return None
    try:
        datos = respuesta.json()
        if not isinstance(datos, dict):
            raise ValueError
    except ValueError:
        if respuesta.status_code == 413:
            print("❌ El modelo es demasiado grande para la web. Bajad max_depth o n_estimators y volved a entrenar.")
            return None
        print(f"❌ La web ha respondido algo raro (código {respuesta.status_code}). Espera unos segundos y "
              "ejecuta la celda otra vez. Si sigue fallando, avisad a los profes.")
        return None
    return respuesta.status_code, datos


def conectar(codigo_equipo):
    """Comprueba el código del equipo con la web y lo recuerda para enviar los modelos."""
    # Sin acentos ni espacios y con el guion normal: «Águila – 1234» → «AGUILA-1234».
    codigo = unicodedata.normalize("NFKD", str(codigo_equipo))
    codigo = "".join(letra for letra in codigo if not unicodedata.combining(letra))
    for raya in "‐‑‒–—―−":
        codigo = codigo.replace(raya, "-")
    codigo = "".join(codigo.encode("ascii", "ignore").decode().split()).upper()
    if not codigo.strip("_"):
        print("❌ Escribe el código de vuestro equipo entre las comillas, por ejemplo \"LOBO-7342\". "
              "Lo veis en la web, en el paso 1.")
        return
    resultado = _llamar_a_la_web("get", "/api/v1/equipo", codigo)
    if resultado is None:
        return
    estado, datos = resultado
    print(datos.get("mensaje", f"❌ La web ha respondido con el código {estado}."))
    if estado != 200:
        return
    _estado["codigo"], _estado["equipo"] = codigo, datos.get("equipo")


def enviar_modelo(modelo, nombre=""):
    """Exporta el modelo y lo envía a la biblioteca del equipo en la web."""
    if not _estado["codigo"]:
        print("❌ Antes de enviar, conectad con vuestro equipo: ejecutad la celda de conectar(CODIGO_EQUIPO) "
              "de la sección 0.")
        return
    cuerpo = json_del_modelo(exportar_modelo(modelo, nombre))
    if len(cuerpo.encode("utf-8")) > MAX_BYTES_MODELO:
        print("❌ El modelo es demasiado grande para la arena. Baja max_depth o n_estimators y vuelve a entrenar.")
        return
    print("⏳ Enviando el modelo a la arena…")
    resultado = _llamar_a_la_web("post", "/api/v1/modelos", _estado["codigo"], cuerpo)
    if resultado is None:
        return
    estado, datos = resultado
    print(datos.get("mensaje", f"❌ La web ha respondido con el código {estado}."))
