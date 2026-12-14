"""Genera los dos notebooks del taller a partir de este archivo y de ayuda/coliseo_ayuda.py.

    uv run python construir.py

- Coliseo.ipynb: el de los alumnos, con los huecos ___ por rellenar.
- Coliseo_solucion.ipynb: el mismo con los huecos rellenos (para nosotros y para los tests).

Nunca se editan los .ipynb a mano (docs/notebook.md §3). Un hueco se escribe ⟦lo que ve el
alumno|la solución⟧ dentro del código de una celda.

Los huecos van siempre entre comillas ("___") o como método (df.___()), nunca sueltos:
en Colab, ___ a secas es una variable de Python (la penúltima salida) y daría errores raros.
"""

import json
import re
from pathlib import Path

AQUI = Path(__file__).parent
AYUDA = (AQUI / "ayuda" / "coliseo_ayuda.py").read_text(encoding="utf-8")
HUECO = re.compile(r"⟦(.*?)\|(.*?)⟧")


def md(texto):
    return {"tipo": "markdown", "texto": texto.strip("\n")}


def codigo(texto, plegada=False):
    return {"tipo": "code", "texto": texto.strip("\n"), "plegada": plegada}


CELDAS = [
    # ------------------------------------------------------------------------------------------
    md("""
# Coliseo: entrena la mente de vuestro gladiador

En la arena, en cada turno, vuestro gladiador elige una de tres acciones: **atacar**, **ataque fuerte** o **defender**.

Para elegir, aprenderá de **miles de combates anteriores**, que los escribas del Coliseo apuntaron a mano en una tabla. Al apuntarlos cometieron errores: antes de aprender de ellos, hay que limpiarlos.

**El plan:**
1. Cargar los combates y mirarlos.
2. Limpiar los errores de los escribas.
3. Entrenar un modelo que decida qué hacer en cada turno.
4. Enviarlo a la arena y combatir.
"""),
    md("""
## 0. Antes de empezar

Esto es un **notebook**: un documento con texto y **celdas de código**. El código se ejecuta en los ordenadores de Google, no en el vuestro.

- Para ejecutar una celda: pulsad ▶ a su izquierda, o haced clic dentro y pulsad **Mayús + Intro**.
- Ejecutad las celdas **en orden**, de arriba abajo.
- Si una celda tiene `___`, hay que rellenar el hueco antes de ejecutarla.
- **Archivo → Guardar una copia en Drive**. Hacedlo ahora: así trabajáis en vuestra copia.
- Si no entendéis una celda, preguntadnos a nosotros: para eso estamos.

**Roles del equipo**
- **Piloto**: ejecuta las celdas y escribe.
- **Analista**: lee en voz alta los resultados y las gráficas.
- **Estratega**: decide las respuestas y qué modelo se envía.
- **Heraldo**: lleva la web del equipo y avisa a los profes si algo falla.

Primero, ejecutad esta celda. Prepara las herramientas del taller: no hace falta abrirla. Si Colab avisa de que el cuaderno no lo ha creado Google, pulsad **Ejecutar de todos modos**.
"""),
    codigo("#@title Preparación: ejecuta esta celda y no la toques\n" + AYUDA
           + '\nprint("✅ Herramientas del Coliseo preparadas.")', plegada=True),
    md("""
**Vuestro código de equipo.** Lo veis en la web del taller, en el paso 1 (por ejemplo `LOBO-7342`). Escribidlo entre las comillas y ejecutad la celda.
"""),
    codigo("""
CODIGO_EQUIPO = ⟦"___"|os.environ.get("COLISEO_CODIGO_EQUIPO", "LOBO-7342")⟧   # vuestro código, entre las comillas
conectar(CODIGO_EQUIPO)
"""),
    # ------------------------------------------------------------------------------------------
    md("""
## 1. Cargar los datos

Los escribas apuntaron cada turno de cada combate en una tabla enorme, un archivo **CSV**. Lo cargamos con **pandas**, la librería de Python para trabajar con tablas, y lo guardamos en una variable que se llama `df` (de *data frame*, «tabla de datos»).

`df.shape` dice cuántas **filas** y **columnas** tiene la tabla.
"""),
    codigo("""
import pandas as pd

df = pd.read_csv(URL_DATOS)
df.shape
"""),
    md("""
Cada fila es **un turno visto por un gladiador**: lo que sabía al empezar el turno, lo que hizo él y lo que hizo su rival. `df.head()` enseña las 5 primeras filas.
"""),
    codigo("df.head()"),
    md("""
**Qué significa cada columna**

| Columna | Qué es |
|---|---|
| `id_combate`, `turno` | Número del combate y del turno (del 1 al 40) |
| `arena`, `fecha`, `gladiador` | Dónde, cuándo y quién |
| `mi_arma`, `mi_armadura` | El equipo de este gladiador |
| `mi_fuerza`, `mi_velocidad`, `mi_defensa` | Sus estadísticas |
| `mi_vida_pct` | Su vida al empezar el turno, en % |
| `rival_arma`, `rival_armadura`, `rival_fuerza`… | Lo mismo, del rival (`ninguna` si el rival es el **león**) |
| `rival_es_leon` | 1 si el rival es el león, 0 si no |
| `rival_ult_1`, `rival_ult_2`, `rival_ult_3` | Lo que hizo el rival en los 3 turnos anteriores (`ninguna` si aún no había turnos) |
| `mi_ult_1`, `mi_ult_2` | Lo que hizo este gladiador en los 2 turnos anteriores |
| `mi_accion` | Lo que hizo este gladiador en este turno |
| `accion_rival` | Lo que hizo el rival en este turno. De aquí saldrá lo que aprende el modelo |
| `resultado_combate` | Cómo acabó el combate para este gladiador: `victoria`, `derrota` o `empate` |
"""),
    # ------------------------------------------------------------------------------------------
    md("""
## 2. Explorar: buscar los errores

Antes de usar unos datos, hay que **mirarlos**. Buscamos errores con cuatro preguntas.

**¿Falta algo?** `df.isnull().sum()` cuenta las celdas vacías de cada columna.
"""),
    codigo("df.isnull().sum()"),
    md("""
Algunas columnas tienen **vacíos**: datos que el escriba no apuntó.

**¿Está todo bien escrito?** `value_counts()` cuenta cuántas veces aparece cada valor de una columna.
"""),
    codigo('df["mi_arma"].value_counts()'),
    md("""
La misma arma aparece escrita de varias formas: `hacha`, `HACHA `, ` hacha`, `Hacha`… Para el ordenador son **armas distintas**.

**¿Hay valores imposibles?** `df.describe()` resume las columnas de números: el mínimo (`min`), el máximo (`max`), la media (`mean`)…
"""),
    codigo("df.describe()"),
    md("""
Mirad el `min` y el `max` de `mi_vida_pct` y de `mi_fuerza`. La vida es un porcentaje: no puede pasar de 100. ¿Y la fuerza, tiene sentido?

**¿Hay filas repetidas?** `df.duplicated().sum()` cuenta las filas idénticas a otra anterior.
"""),
    codigo("df.duplicated().sum()"),
    md("""
Hay combates apuntados dos veces.
"""),
    # ------------------------------------------------------------------------------------------
    md("""
## 3. Limpiar los datos

El modelo aprende de los datos: si los datos tienen errores, aprende los errores, y en la arena y en la forja decidiréis mal. Los arreglamos uno a uno. Después de cada arreglo, `comprobar()` dice si está bien ✅ o qué falta ❌.

### 3.1 El texto mal escrito

**Ejemplo** con una tabla pequeña:

```python
mini = pd.DataFrame({"arma": ["hacha", "HACHA ", " Hacha"]})
mini["arma"] = mini["arma"].str.strip().str.lower()
```

- `.str.strip()` quita los espacios del principio y del final: `"HACHA "` → `"HACHA"`.
- `.str.lower()` pasa todo a minúsculas: `"HACHA"` → `"hacha"`.
- `mini["arma"] = …` guarda el resultado en la misma columna.

Al final, las tres filas dicen `hacha`. Ahora, con nuestras cuatro columnas de texto:
"""),
    codigo("""
df["mi_arma"] = df["mi_arma"].str.strip().str.lower()
df["rival_arma"] = df["rival_arma"].str.strip().str.lower()
df["mi_armadura"] = df["mi_armadura"].str.strip().str.lower()
df["rival_armadura"] = df["⟦___|rival_armadura⟧"].str.strip().str.lower()   # ¿qué columna?

df["mi_arma"].value_counts()
"""),
    codigo('comprobar("texto", df)'),
    md("""
### 3.2 Una primera conclusión

Con el texto arreglado ya podemos analizar algo. Pregunta para el estratega: **¿con qué arma se gana más?**

La gráfica enseña, para cada arma, en qué % de las filas el gladiador acabó ganando su combate.
"""),
    codigo("grafica_victorias_por_arma(df)"),
    md("""
Con estos datos, ¿qué arma llevaríais a la arena? Apuntadla.
"""),
    codigo("""
ARMA_ELEGIDA = "⟦___|hacha⟧"   # espada, lanza, hacha o tridente
print("Apuntado: llevaríamos", ARMA_ELEGIDA)
"""),
    md("""
### 3.3 Las filas repetidas

Un escriba apuntó **dos veces** algunos combates. Un combate repetido cuenta doble, así que hay que quitar las copias. Antes, guardamos una copia de la tabla con las filas repetidas (`df_antes`), para poder compararla luego.

**Ejemplo:**

```python
mini = pd.DataFrame({"arma": ["hacha", "lanza", "hacha"], "turno": [1, 1, 1]})
mini = mini.drop_duplicates()
```

`drop_duplicates()` deja solo la primera vez que aparece cada fila. Quedan 2 filas: la tercera era idéntica a la primera.
"""),
    codigo("""
df_antes = copia_para_comparar(df)   # una copia con las filas repetidas, para comparar luego

print("Filas antes:  ", len(df_antes))
df = df.⟦___|drop_duplicates⟧()   # ¿qué método quita las filas repetidas?
print("Filas después:", len(df))
"""),
    codigo('comprobar("duplicados", df)'),
    md("""
### 3.4 Los vacíos

Hay dos formas de arreglar un dato que falta:
- **Rellenarlo** con un valor razonable. Para las vidas y la velocidad usamos la **mediana**: el valor que queda en el medio de la columna.
- **Eliminar la fila**. Lo hacemos cuando falta `accion_rival`: si no sabemos qué hizo el rival, esa fila no sirve para aprender.

**Ejemplo:**

```python
mini = pd.DataFrame({"vida": [80, None, 40], "accion": ["atacar", "defender", None]})
mini["vida"] = mini["vida"].fillna(mini["vida"].median())
mini = mini.dropna(subset=["accion"])
```

- `mini["vida"].median()` calcula la mediana de la columna: 60.
- `.fillna(…)` rellena los vacíos con ese valor.
- `.dropna(subset=["accion"])` elimina las filas que tienen vacía la columna `accion`.
"""),
    codigo("""
print("Filas antes:  ", len(df))
df["mi_vida_pct"] = df["mi_vida_pct"].fillna(df["mi_vida_pct"].median())
df["rival_vida_pct"] = df["rival_vida_pct"].fillna(df["rival_vida_pct"].median())
df["rival_velocidad"] = df["rival_velocidad"].fillna(df["rival_velocidad"].⟦___|median⟧())   # ¿con qué valor rellenamos?
df = df.dropna(subset=["accion_rival"])
print("Filas después:", len(df))
"""),
    codigo('comprobar("vacios", df)'),
    md("""
### 3.5 Los valores imposibles

Una vida del 250 % o una fuerza de 999 no pueden existir. Nos quedamos solo con las filas **posibles**: la vida entre 0 y 100 y la fuerza entre 0 y 40.

**Ejemplo:**

```python
mini = pd.DataFrame({"vida": [80, 250, 40]})
mini = mini[mini["vida"].between(0, 100)]
```

- `mini["vida"].between(0, 100)` le pregunta a cada fila «¿está tu vida entre 0 y 100?» y responde `True` o `False`.
- `mini[…]` se queda solo con las filas que han respondido `True`: la de 250 desaparece.
"""),
    codigo("""
print("Filas antes:  ", len(df))
df = df[df["mi_vida_pct"].between(0, 100)]
df = df[df["⟦___|mi_fuerza⟧"].between(0, 40)]   # ¿en qué columna está la fuerza?
print("Filas después:", len(df))
"""),
    codigo('comprobar("imposibles", df)'),
    md("""
### 3.6 La misma gráfica, con los datos limpios

Volvemos a hacer la gráfica de la sección 3.2.
"""),
    codigo("""
print("Antes elegisteis:", ARMA_ELEGIDA)
grafica_victorias_por_arma(df)
"""),
    md("""
**Discutidlo un minuto en el grupo:** ¿ha cambiado algo? ¿Por qué?

Después, elegid la explicación correcta:

- **a)** Al quitar los vacíos han desaparecido victorias de la hacha.
- **b)** Muchos de los combates repetidos los había ganado un gladiador con hacha, así que sus victorias contaban doble.
- **c)** Al pasar el texto a minúsculas se han juntado varias armas.
- **d)** La hacha solo es buena contra el león.
"""),
    codigo("""
RESPUESTA = "⟦_|b⟧"   # a, b, c o d
comprobar("respuesta", RESPUESTA)
"""),
    md("""
**Si os atascáis**, investigad los combates repetidos: ¿con qué arma los ganaron? Rellenad el hueco con la columna que dice el arma del gladiador.
"""),
    codigo("""
repetidas = df_antes[df_antes.duplicated()]
ganadas = repetidas[repetidas["resultado_combate"] == "victoria"]
ganadas["⟦___|mi_arma⟧"].value_counts()   # ¿qué columna dice el arma?
"""),
    # ------------------------------------------------------------------------------------------
    md("""
## 4. La etiqueta: qué tiene que aprender el modelo

En cada turno, vuestro gladiador tiene que **adivinar qué hará el rival** y responder con la acción que le gana:

| Si el rival… | gana… | porque… |
|---|---|---|
| ataca | **defender** | bloqueas y contraatacas |
| hace un ataque fuerte | **atacar** | le cortas la carga |
| defiende | **fuerte** | rompes su guardia |

Esa acción ganadora es la **etiqueta**: lo que el modelo tiene que aprender a predecir. La calculamos a partir de `accion_rival` con el diccionario `CONTRA`, que ya está preparado. `.map(CONTRA)` cambia cada acción del rival por la que le gana.
"""),
    codigo("""
print(CONTRA)
df["accion_ganadora"] = df["⟦___|accion_rival⟧"].map(CONTRA)   # ¿de qué columna sale la etiqueta?
df[["accion_rival", "accion_ganadora"]].head()
"""),
    codigo('comprobar("etiqueta", df)'),
    md("""
**¿Qué acción gana más veces?** `value_counts(normalize=True)` da la proporción de cada valor (1 = 100 %).
"""),
    codigo('df["accion_ganadora"].value_counts(normalize=True)'),
    md("""
Una acción gana muchas más veces que las otras. Si vuestro modelo dijera **siempre** esa acción, ya acertaría ese % de turnos sin pensar. Ese es **el listón a superar**: elegir al azar acertaría solo un 33 %, pero un buen modelo tiene que acertar más que el listón.

⚠️ **Lo que el modelo NO puede usar:** `accion_rival`, `mi_accion` y `resultado_combate`. Se saben **después** del turno: en la arena, cuando vuestro gladiador decide, todavía no existen. Usarlas sería como mirar el resultado antes de jugar.
"""),
    # ------------------------------------------------------------------------------------------
    md("""
## 5. Preparar las entradas

El modelo solo entiende **números**, y la arena le pasará siempre las mismas **46 columnas**, en el mismo orden. `preparar_entradas(df)` las fabrica: copia los números y convierte cada texto en columnas de 0 y 1 (por ejemplo, `mi_arma_hacha` vale 1 si el arma es la hacha y 0 si no).

- `X`: las **entradas**, lo que sabe el gladiador al empezar el turno.
- `y`: la **etiqueta**, lo que tiene que responder.
"""),
    codigo("""
X = preparar_entradas(df)
y = df["accion_ganadora"]
X.head()
"""),
    codigo('comprobar("entradas", X, y)'),
    md("""
**Entrenamiento y test.** Para saber si el modelo ha aprendido de verdad, le escondemos una parte de las filas: entrena con el 80 % (**entrenamiento**) y lo examinamos con el 20 % que no ha visto nunca (**test**). Como estudiar con unos exámenes y examinarse con otros.
"""),
    codigo("""
from sklearn.model_selection import train_test_split

X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42, stratify=y)
print("Entrenamiento:", len(X_train), "filas")
print("Test:         ", len(X_test), "filas")
"""),
    # ------------------------------------------------------------------------------------------
    md("""
## 6. Elegir algoritmo y entrenar

**Árbol de decisión** (`"arbol"`). Preguntas de sí o no, una detrás de otra («¿el rival atacó en el último turno?», «¿mi vida es menor que 30?») hasta llegar a una decisión.
- ✅ Se entiende: lo podéis dibujar.
- ⚠️ Si es muy profundo, memoriza los combates en vez de aprender.

**Random Forest** (`"bosque"`). Muchos árboles distintos que votan. Cada uno aprende con una parte diferente de los datos.
- ✅ Suele acertar más que un árbol solo.
- ⚠️ Tarda más y no se puede dibujar entero.

**Gradient Boosting** (`"boosting"`). Árboles pequeños en fila: cada uno corrige los errores de los anteriores.
- ✅ Aprende de sus errores: cada árbol se fija en lo que fallaron los anteriores.
- ⚠️ Es el más lento de entrenar.

**Los parámetros**
- `max_depth`: cuántas preguntas seguidas puede hacer cada árbol. Más profundo da más detalle, pero también más riesgo de memorizar. Máximo en la arena: 8 (3 en el boosting).
- `n_estimators`: cuántos árboles (bosque, máximo 50) o rondas (boosting, máximo 100). El árbol solo no lo usa.
"""),
    codigo("""
ALGORITMO = "bosque"   # "arbol", "bosque" o "boosting"

modelo = entrenar(ALGORITMO, X_train, y_train, max_depth=6, n_estimators=30)
"""),
    codigo('comprobar("modelo", modelo)'),
    # ------------------------------------------------------------------------------------------
    md("""
## 7. ¿Es bueno vuestro gladiador?

Examinamos el modelo con las filas de test, que no ha visto nunca:
- **Acierto**: en qué % de los turnos elige la acción ganadora. Comparadlo con el azar y con el listón.
- **Matriz de confusión**: cada fila es lo que había que hacer y cada columna, lo que dijo el modelo. La diagonal son los aciertos. ¿En qué se equivoca?
- **Importancia**: las columnas en las que más se fija el modelo para decidir.
"""),
    codigo("mostrar_metricas(modelo, X_test, y_test)"),
    md("""
Si es un árbol o un bosque, podéis ver sus primeras preguntas:
"""),
    codigo("dibujar_arbol(modelo)"),
    md("""
**Probad otra cosa.** Volved a la sección 6, cambiad el algoritmo o los parámetros, y ejecutad otra vez la celda de entrenar y la de métricas. Esta tabla guarda todos vuestros intentos:
"""),
    codigo("ver_historial()"),
    # ------------------------------------------------------------------------------------------
    md("""
## 8. Enviar a la arena

Cuando tengáis un modelo que os guste, enviadlo a la web con un nombre para reconocerlo. Podéis enviar tantos como queráis: todos se guardan en la **biblioteca** del equipo, y en la web elegís cuál lucha.
"""),
    codigo("""
enviar_modelo(modelo, nombre="mi-modelo")   # cambiad el nombre si queréis
"""),
    md("""
### Después de enviarlo

1. En la web, id al **sparring** y probad el modelo contra los bots.
2. Si pierde mucho, volved a la sección 6, entrenad otro y enviadlo.
3. En la **forja**, elegid el arma y la armadura de vuestro gladiador. Acordaos de lo que pasó con la hacha al quitar los combates repetidos.
"""),
]


def rellenar(texto, solucion):
    return HUECO.sub(lambda m: m.group(2) if solucion else m.group(1), texto)


def notebook(solucion):
    celdas = []
    for i, celda in enumerate(CELDAS, start=1):
        texto = rellenar(celda["texto"], solucion)
        fuente = texto.splitlines(keepends=True)
        if celda["tipo"] == "markdown":
            celdas.append({"cell_type": "markdown", "id": f"celda-{i:02d}", "metadata": {}, "source": fuente})
        else:
            metadatos = {"cellView": "form"} if celda["plegada"] else {}
            celdas.append({"cell_type": "code", "id": f"celda-{i:02d}", "metadata": metadatos,
                           "execution_count": None, "outputs": [], "source": fuente})
    return {
        "cells": celdas,
        "metadata": {
            "colab": {"provenance": [], "toc_visible": True},
            "kernelspec": {"display_name": "Python 3", "language": "python", "name": "python3"},
            "language_info": {"name": "python"},
        },
        "nbformat": 4,
        "nbformat_minor": 5,
    }


def escribir(nombre, solucion):
    destino = AQUI / nombre
    destino.write_text(json.dumps(notebook(solucion), ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    return destino


if __name__ == "__main__":
    for nombre, solucion in (("Coliseo.ipynb", False), ("Coliseo_solucion.ipynb", True)):
        print("✅", escribir(nombre, solucion).name)
