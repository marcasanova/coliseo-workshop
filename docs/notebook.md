# Notebook de Colab — Coliseo

> Responsable: **Jordi**. Issues #9–#13. Usa el CSV y los contratos de [contratos.md](contratos.md).

## 1. Principios

Los alumnos **no han programado nunca**. El notebook tiene que poder seguirse ejecutando celdas, entendiendo qué pasa y rellenando muy pocos huecos.

- **Cada paso sigue el mismo patrón:**
  1. Markdown con qué vamos a hacer y por qué, en lenguaje llano y con la metáfora del coliseo.
  2. Markdown «**Ejemplo**» con un bloque de código de ejemplo sobre una tabla mini de 3–4 filas, explicado línea a línea.
  3. Celda de código **lista para ejecutar** (o con un hueco `___` y una pista en un comentario).
  4. Celda `comprobar("nombre_del_paso", ...)` que da ✅ o ❌ con una pista.
- **Sin emojis de adorno ni frases de relleno** (14/12/2026). Solo quedan los que dicen algo: ✅ bien, ❌ mal, ⚠️ aviso y ⏳ espera (y ▶ para nombrar el botón de ejecutar). Un test lo comprueba.
- Mostrar siempre el resultado: `head()`, tablas y gráficas tras cada transformación.
- Huecos: **pocos y fáciles** (cambiar un nombre de columna, elegir un valor). Nunca escribir una función entera.
- Las dudas se **preguntan a los profes**, no a Gemini (14/12/2026): «Si no entendéis una celda, preguntadnos a nosotros». Un test comprueba que el notebook no nombra a Gemini.
- **No se dice qué algoritmo acierta más** (14/12/2026), para que prueben los tres. Un test lo comprueba.
- Duración objetivo: **~39 min** (explorar 8, limpiar y descubrir la trampa 19, entrenar 7, enviar 5).

## 2. Reparto y ejecución

- El notebook final (`Coliseo.ipynb`) se sube a un **Google Drive del taller** y se comparte con «cualquiera con el enlace: lector». La web enlaza ese notebook en el paso 1 del panel del equipo.
- Cada alumno lo abre con su cuenta de Google. Se ejecuta en la **nube de Google** (nada se instala en su portátil). Para guardar su trabajo: **Archivo → Guardar una copia en Drive** (se explica en la sección 0).
- Solo usa librerías que ya trae Colab: `pandas`, `numpy`, `scikit-learn`, `matplotlib`, `requests`. **Sin `pip install`.**
- El CSV se lee desde la web del taller (`/datos/combates_coliseo.csv`).
- Probado con dos juegos de versiones: las del `uv.lock` (pandas 3, scikit-learn 1.10) y las de Colab el 14/12/2026 (Python 3.13, pandas 2.2.3, numpy 2.4.6, scikit-learn 1.6.1, IPython 7.34, matplotlib 3.10).

## 3. Código de ayuda (dentro del notebook)

Primera celda de código, con el título «Preparación: ejecuta esta celda y no la toques» y **plegada** (`#@title` + `cellView: form`). Contiene:

| Función | Qué hace |
|---|---|
| `URL_WEB`, `URL_DATOS` | Dirección de la web del taller y del CSV |
| `conectar(CODIGO_EQUIPO)` | Llama a `GET /api/v1/equipo`, enseña el `mensaje` y recuerda el código para enviar. Quita acentos y espacios y cambia las rayas por guiones («Águila – 1234» → `AGUILA-1234`) |
| `grafica_victorias_por_arma(df)` | La gráfica de la trampa: % de filas ganadas por arma (como el criterio 3 de [dataset.md §8](dataset.md)) |
| `copia_para_comparar(df)` | La copia `df_antes` de la sección 3.3. Si la celda se ejecuta dos veces, devuelve la de la primera vez, con las filas repetidas |
| `comprobar(paso, ...)` | Valida cada paso y escribe ✅ o ❌ con una pista |
| `CONTRA` | El diccionario de la etiqueta |
| `preparar_entradas(df)` | Devuelve la `X` de 46 columnas en el orden de [contratos.md §2](contratos.md#2-entradas-del-modelo-esquema-fijo). Si quedan valores raros, avisa con ⚠️ y no falla |
| `entrenar(algoritmo, X_train, y_train, max_depth=…, n_estimators=…)` | Crea y entrena el modelo con semilla fija. Si un parámetro pasa del límite del contrato, avisa y usa el límite |
| `mostrar_metricas(modelo, X_test, y_test)` | Acierto frente al azar y al listón, matriz de confusión e importancia de variables. Apunta el intento en el historial |
| `dibujar_arbol(modelo)` | Los 3 primeros niveles del árbol (o del primer árbol del bosque) |
| `ver_historial()` | Tabla con cada intento (algoritmo, parámetros, acierto) para comparar |
| `exportar_modelo(modelo, nombre)` | Convierte el modelo al JSON `coliseo-modelo/1` |
| `enviar_modelo(modelo, nombre)` | Exporta y envía a `POST /api/v1/modelos`; enseña el `mensaje` de la API tal cual |

**Fuente:** el código vive en `notebook/ayuda/coliseo_ayuda.py` (con sus tests en pytest). `notebook/construir.py` lo **incrusta** en la primera celda y genera `Coliseo.ipynb` (se sube al repo) y `Coliseo_solucion.ipynb` (con los huecos rellenos; git lo ignora para que no circulen las respuestas). Nunca se edita el `.ipynb` a mano.

```bash
cd notebook
uv run python construir.py   # genera los dos notebooks
uv run pytest                # tests: código de ayuda, exportador y los dos notebooks ejecutados enteros
```

Con el mismo código de ayuda se generan dos cosas para el resto del repo:
- `generar_paridad.py`: los fixtures de paridad del motor ([calidad.md §2](calidad.md)).
- `generar_referencia.py`: el modelo de los profes con el que juega el bot difícil, y los dos modelos de alumno del test de equilibrio ([motor.md §5](motor.md#5-bots-león-y-personalidades)).
- `equipos_de_prueba.py`: prepara equipos de prueba para ensayar el torneo con modelos de verdad (14/12/2026). Lee un archivo con un código de equipo por línea (copiados del panel de admin; se guarda **fuera del repo**) y, con cada código, entra en la web, forja el gladiador y envía un modelo entrenado como en el notebook de solución. Hay 8 recetas distintas (árbol, bosque y boosting de varios tamaños; seis combinaciones de arma y armadura). Tarda unos 20 s. La web tiene que estar en entrenamiento: `uv run python equipos_de_prueba.py ~/Desktop/codigos.txt` (con `--web http://127.0.0.1:3100`, contra la local).

**Nunca hay errores en rojo.** Las funciones escriben mensajes y no devuelven nada (para que la celda no enseñe `True` o un diccionario). Cuando no se puede seguir se lanza `ErrorColiseo`, y la celda de preparación registra un manejador de IPython que enseña solo un mensaje corto para:
- `ErrorColiseo`: su mensaje.
- Un hueco sin rellenar: «❌ Falta rellenar el hueco ___ de esta celda».
- `NameError` de una variable del notebook (una celda de arriba sin ejecutar o que falló): «❌ «modelo» todavía no existe. Ejecuta antes las celdas de arriba, en orden».
- `NameError` de cualquier otra palabra: «❌ Python no conoce «hacha». ¿Faltan las comillas?».
- `KeyError` de una columna: «❌ La tabla no tiene la columna «accion_ganadora»…».
- `AttributeError` (`df.drop_duplicate()`), `TypeError` «not callable» (paréntesis de más), `SyntaxError` (comillas sin cerrar) y `ValueError` con vacíos al separar entrenamiento y test.
- El resto de errores salen como siempre. En todos, `%tb` enseña el error entero (para los profes).

Lo decide `mensaje_para_error()`, y lo prueban `tests/test_errores.py` y, en un kernel de verdad, `tests/test_notebook.py`.

**Los huecos van entre comillas (`"___"`) o como método (`df.___()`), nunca sueltos:** en Colab, `___` a secas es una variable de IPython (la penúltima salida) y daría errores raros. Un test lo comprueba.

Para los tests, `COLISEO_URL_WEB`, `COLISEO_URL_DATOS` y `COLISEO_CODIGO_EQUIPO` (solo en la solución) cambian la web, el CSV y el código de equipo sin tocar el notebook.

## 4. Secciones

### 0. Bienvenida (2 min)
- Qué es Colab, qué es una celda y cómo se ejecuta (▶ o Mayús + Intro).
- Guardar una copia en Drive.
- Roles del equipo (piloto, analista, estratega, heraldo).
- Celda de preparación (código de ayuda). Si el notebook se abre desde GitHub sin guardar copia, Colab avisa de que no lo ha creado Google: hay que pulsar «Ejecutar de todos modos». El notebook lo dice.
- `CODIGO_EQUIPO = "___"` y `conectar(CODIGO_EQUIPO)` → `GET /api/v1/equipo` → «✅ Hola, equipo Lobos. ¡A por ello!».

### 1. Cargar los datos (2 min)
- `pd.read_csv(URL)`, `df.shape`, `df.head()`.
- Diccionario de columnas: qué significa cada una (tabla en Markdown).

### 2. Explorar (4 min)
- `df.info()` y `df.isnull().sum()`: hay vacíos.
- `df['mi_arma'].value_counts()`: «hacha» aparece escrita de varias formas.
- `df.describe()`: vida de 250 %, fuerza 999.
- `df.duplicated().sum()`: hay duplicados. **Sin relacionarlo todavía con nada**.

### 3. Limpiar y descubrir la trampa (19 min)

Empieza explicando **para qué se limpia** («si los datos tienen errores, el modelo aprende los errores, y en la arena y en la forja decidiréis mal»). Cada problema con su historia ([dataset.md §5](dataset.md#5-suciedad)) y su patrón explicación → ejemplo → celda → `comprobar()`.

**La trampa no se anuncia.** El notebook nunca dice «trampa» ni avisa de que la gráfica va a cambiar: los alumnos tienen que darse cuenta y razonar por qué. Orden:

1. **Texto** (`.str.strip().str.lower()` en las columnas de arma y armadura). Va primero para que la gráfica siguiente salga limpia y convenza.
2. **«Una primera conclusión»**: gráfica de % de victorias por arma, presentada como un análisis normal. La hacha sale la primera. Celda: `ARMA_ELEGIDA = "___"  # ¿qué arma llevaríais a la arena?`. Se guarda.
3. **Duplicados** (`drop_duplicates`). Justo antes, `df_antes = df.copy()` («guardamos una copia para comparar luego»).
4. **Vacíos** (rellenar con la mediana; eliminar las filas sin `accion_rival`).
5. **Valores imposibles** (filtrar: vida 0–100, fuerza 0–40). Va **después** de los vacíos: `between()` responde `False` en una celda vacía, así que filtrar antes de rellenar borraría sin avisar unas 3.000 filas con la vida vacía.

Cada celda de limpieza escribe las filas de antes y de después: es lo que usa la primera pista («¿qué paso ha quitado más filas?»). Con el CSV publicado: duplicados 56.304 → 49.940, vacíos → 49.392, imposibles → 49.141.
6. **«La misma gráfica, con los datos limpios»** (4 min): la misma gráfica, sin comentarios. Se recuerda su `ARMA_ELEGIDA`.
   - Primero, **1 minuto para discutirlo en el grupo**: «¿Ha cambiado algo? ¿Por qué?».
   - Después, `RESPUESTA = "_"` con 4 opciones y `comprobar("respuesta", RESPUESTA)` (no se llama «trampa» para no anunciarla; la palabra no sale en el notebook, ni en el código de ayuda):
     - a) Al quitar los vacíos han desaparecido victorias de la hacha.
     - b) Muchos de los combates repetidos los había ganado un gladiador con hacha, así que sus victorias contaban doble. ✅
     - c) Al pasar el texto a minúsculas se han juntado varias armas.
     - d) La hacha solo es buena contra el león.
   - Si fallan, **pistas de menos a más**, sin dar la solución:
     1. «¿Qué paso de la limpieza ha quitado más filas?»
     2. «Investigad los combates repetidos»: celda que filtra `df_antes[df_antes.duplicated()]`, se queda con las filas de `victoria` y cuenta `mi_arma` (el hueco) → la hacha domina (2.669 filas; la segunda, 264).
   - Al acertar, `comprobar` da la lección en una frase: «Los datos repetidos hacen que algo parezca más frecuente o mejor de lo que es. Antes de sacar conclusiones, hay que limpiar los datos».
   - Nosotros lo remarcamos en voz alta al final de la sección.

### 4. La etiqueta: qué tiene que predecir el modelo (3 min)
- Explicación: el modelo tiene que adivinar qué hará el rival y responder con la acción que lo contrarresta.
- `CONTRA` ya viene en el código de ayuda; el alumno rellena la columna: `df['accion_ganadora'] = df['___'].map(CONTRA)`.
- **Datos desbalanceados**: `df['accion_ganadora'].value_counts(normalize=True)` → «si nuestro modelo dijera siempre la más común, ya acertaría un X %». Ese es **el listón a superar**, no el 33 %.
- Por qué **no** se usan `accion_rival`, `mi_accion` ni `resultado_combate` como entradas (se conocen **después** del turno: sería hacer trampa y en la arena no existen).

### 5. Preparar las entradas (2 min)
- `X = preparar_entradas(df)`, `y = df['accion_ganadora']`.
- Separar entrenamiento y test (80/20, estratificado) explicando por qué.

### 6. Elegir algoritmo y entrenar (5 min)
- Tarjetas en Markdown de los 3 algoritmos (qué son, ventaja, riesgo).
- `ALGORITMO = "bosque"  # "arbol", "bosque" o "boosting"` y parámetros con su explicación y límites.
- `modelo = entrenar(ALGORITMO, X_train, y_train, max_depth=6, n_estimators=30)`. Con los datos limpios: árbol 6 → 63,7 %, bosque 30×6 → 64,4 %, boosting 100×3 → 69,5 % (tarda ~10 s en un Mac; en Colab, hasta un minuto). El listón es el 54,1 %.

### 7. ¿Es bueno mi gladiador? (5 min)
- `mostrar_metricas(...)`: acierto frente al 33 % del azar y frente al listón de la sección 4 (decir siempre la acción más común), matriz de confusión explicada («¿en qué acciones se equivoca?») e importancia de variables («¿en qué se fija?»).
- `dibujar_arbol(modelo)`: los 3 primeros niveles (`plot_tree`).
- `ver_historial()` para comparar intentos. Invitación a probar otro algoritmo o parámetros.

### 8. Enviar a la arena (5 min)
- `enviar_modelo(modelo, nombre="mi-modelo")` → mensaje de la API. El modelo más grande que deja la arena (bosque 50×8) ocupa 1,4 MB: cabe en los 2 MB.
- Explicar el ciclo: enviar → probar en el sparring de la web → volver a entrenar si hace falta. Todos los modelos quedan en su biblioteca y en la web eligen cuál lucha.

## 5. `comprobar()`

- Un identificador por paso: `"texto"`, `"duplicados"`, `"vacios"`, `"imposibles"`, `"respuesta"`, `"etiqueta"`, `"entradas"`, `"modelo"`.
- `"respuesta"` es distinto: comprueba la opción múltiple de la sección 3.6 y, si falla, da la siguiente pista.
- Compara con lo esperado sin revelar la solución: p. ej. «❌ Aún quedan 6364 filas repetidas. Pista: mira el método drop_duplicates()».
- Nunca lanza errores: siempre un mensaje en castellano.

## 6. Hecho cuando

- [x] `Coliseo_solucion.ipynb` se ejecuta de principio a fin en la CI, contra una API falsa en local, y el modelo que llega cumple el contrato.
- [x] `Coliseo.ipynb` sin rellenar no da ningún error en rojo.
- [ ] `Coliseo_solucion.ipynb` se ejecuta en Colab y su modelo llega a la API de producción.
- [ ] Una persona que no ha programado lo sigue sin ayuda en ~35 min.
- [ ] El enlace de Colab a `Coliseo.ipynb` está en `NOTEBOOK_URL` ([despliegue.md §5](despliegue.md#5-notebook-en-colab)).
