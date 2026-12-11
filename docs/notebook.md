# Notebook de Colab — Coliseo

> Responsable: **Jordi**. Issues #9–#13. Usa el CSV y los contratos de [contratos.md](contratos.md).

## 1. Principios

Los alumnos **no han programado nunca**. El notebook tiene que poder seguirse ejecutando celdas, entendiendo qué pasa y rellenando muy pocos huecos.

- **Cada paso sigue el mismo patrón:**
  1. Markdown «🎯 Qué vamos a hacer y por qué», en lenguaje llano y con la metáfora del coliseo.
  2. Markdown «🔍 Ejemplo» con un bloque de código de ejemplo sobre una tabla mini de 3–4 filas, explicado línea a línea.
  3. Celda de código **lista para ejecutar** (o con un hueco `___` y una pista en un comentario).
  4. Celda `comprobar("nombre_del_paso", ...)` que da ✅ o ❌ con una pista.
- Mostrar siempre el resultado: `head()`, tablas y gráficas tras cada transformación.
- Huecos: **pocos y fáciles** (cambiar un nombre de columna, elegir un valor). Nunca escribir una función entera.
- Invitar a usar **Gemini de Colab** para preguntar qué hace una celda.
- Duración objetivo: **~39 min** (explorar 8, limpiar y descubrir la trampa 19, entrenar 7, enviar 5).

## 2. Reparto y ejecución

- El notebook final (`Coliseo.ipynb`) se sube a un **Google Drive del taller** y se comparte con «cualquiera con el enlace: lector». La web enlaza ese notebook en el paso 1 del panel del equipo.
- Cada alumno lo abre con su cuenta de Google. Se ejecuta en la **nube de Google** (nada se instala en su portátil). Para guardar su trabajo: **Archivo → Guardar una copia en Drive** (se explica en la sección 0).
- Solo usa librerías que ya trae Colab: `pandas`, `numpy`, `scikit-learn`, `matplotlib`, `requests`. **Sin `pip install`.**
- El CSV se lee desde la web del taller (`/datos/combates_coliseo.csv`).

## 3. Código de ayuda (dentro del notebook)

Primera celda de código, con el título «⚙️ Preparación: ejecuta esta celda y no la toques» y **plegada**. Contiene:

| Función | Qué hace |
|---|---|
| `URL_WEB` | Dirección de la web del taller |
| `comprobar(paso, ...)` | Valida cada paso y muestra ✅ o ❌ con una pista |
| `preparar_entradas(df)` | Devuelve la `X` de 46 columnas en el orden de [contratos.md §2](contratos.md#2-entradas-del-modelo-esquema-fijo) |
| `entrenar(algoritmo, **parametros)` | Crea y entrena el modelo aplicando los límites del contrato |
| `mostrar_metricas(modelo, X_test, y_test)` | Acierto vs azar, matriz de confusión e importancia de variables |
| `historial` | Tabla con cada intento (algoritmo, parámetros, acierto) para comparar |
| `exportar_modelo(modelo, nombre)` | Convierte el modelo al JSON `coliseo-modelo/1` |
| `enviar_modelo(modelo, nombre)` | Exporta y envía a `POST /api/v1/modelos`; muestra el `mensaje` de la API |

**Fuente:** el código vive en `notebook/ayuda/coliseo_ayuda.py` (con sus tests en pytest). Un script `notebook/construir.py` lo **incrusta** en la primera celda y genera `Coliseo.ipynb` y `Coliseo_solucion.ipynb` (con los huecos rellenos, para CI y para nosotros). Nunca se edita el `.ipynb` a mano.

## 4. Secciones

### 0. Bienvenida (2 min)
- Qué es Colab, qué es una celda y cómo se ejecuta (▶ o Mayús + Intro).
- Guardar una copia en Drive.
- Roles del equipo (piloto, analista, estratega, heraldo).
- Celda de preparación (código de ayuda).
- `CODIGO_EQUIPO = "___"` → llamada a `GET /api/v1/equipo` → «✅ Hola, equipo Lobos».

### 1. Cargar los datos (2 min)
- `pd.read_csv(URL)`, `df.shape`, `df.head()`.
- Diccionario de columnas: qué significa cada una (tabla en Markdown).

### 2. Explorar (4 min)
- `df.info()` y `df.isnull().sum()`: hay vacíos.
- `df['mi_arma'].value_counts()`: «hacha» aparece escrita de varias formas.
- `df.describe()`: vida de 250 %, fuerza 999.
- `df.duplicated().sum()`: hay duplicados. **Sin relacionarlo todavía con nada**.

### 3. Limpiar y descubrir la trampa (19 min)

Empieza explicando **para qué se limpia** («si los datos mienten, el modelo aprende mentiras y elegimos mal en la forja»). Cada problema con su historia ([dataset.md §5](dataset.md#5-suciedad)) y su patrón explicación → ejemplo → celda → `comprobar()`.

**La trampa no se anuncia.** El notebook nunca dice «trampa» ni avisa de que la gráfica va a cambiar: los alumnos tienen que darse cuenta y razonar por qué. Orden:

1. **Texto** (`.str.strip().str.lower()` en las columnas de arma y armadura). Va primero para que la gráfica siguiente salga limpia y convenza.
2. **«Una primera conclusión»**: gráfica de % de victorias por arma, presentada como un análisis normal. La hacha sale la primera. Celda: `ARMA_ELEGIDA = "___"  # ¿qué arma llevaríais a la arena?`. Se guarda.
3. **Duplicados** (`drop_duplicates`). Justo antes, `df_antes = df.copy()` («guardamos una copia para comparar luego»).
4. **Valores imposibles** (filtrar: vida 0–100, fuerza 0–40).
5. **Vacíos** (rellenar con la mediana; eliminar las filas sin `accion_rival`).
6. **«¿Seguís pensando lo mismo?»** (4 min): la misma gráfica, sin comentarios. Se recuerda su `ARMA_ELEGIDA`.
   - Primero, **1 minuto para discutirlo en el grupo**: «¿Ha cambiado algo? ¿Por qué?».
   - Después, `RESPUESTA = "_"` con 4 opciones y `comprobar("trampa", RESPUESTA)`:
     - a) Al quitar los vacíos han desaparecido victorias de la hacha.
     - b) Muchos de los combates repetidos los había ganado un gladiador con hacha, así que sus victorias contaban doble. ✅
     - c) Al pasar el texto a minúsculas se han juntado varias armas.
     - d) La hacha solo es buena contra el león.
   - Si fallan, **pistas de menos a más**, sin dar la solución:
     1. «¿Qué paso de la limpieza ha quitado más filas?»
     2. «Investigad los combates repetidos»: celda con un hueco que filtra `df_antes[df_antes.duplicated()]` y cuenta el arma de los ganadores → la hacha domina.
   - Al acertar, `comprobar` da la lección en una frase: «Los datos repetidos hacen que algo parezca más frecuente o mejor de lo que es. Antes de sacar conclusiones, limpia».
   - Nosotros lo remarcamos en voz alta al final de la sección.

### 4. La etiqueta: qué tiene que predecir el modelo (3 min)
- Explicación: el modelo tiene que adivinar qué hará el rival y responder con la acción que lo contrarresta.
- `CONTRA = {...}` y `df['accion_ganadora'] = df['accion_rival'].map(CONTRA)`.
- **Datos desbalanceados**: `df['accion_ganadora'].value_counts(normalize=True)` → «si nuestro modelo dijera siempre la más común, ya acertaría un X %». Ese es **el listón a superar**, no el 33 %.
- Por qué **no** se usan `accion_rival`, `mi_accion` ni `resultado_combate` como entradas (se conocen **después** del turno: sería hacer trampa y en la arena no existen).

### 5. Preparar las entradas (2 min)
- `X = preparar_entradas(df)`, `y = df['accion_ganadora']`.
- Separar entrenamiento y test (80/20, estratificado) explicando por qué.

### 6. Elegir algoritmo y entrenar (5 min)
- Tarjetas en Markdown de los 3 algoritmos (qué son, ventaja, riesgo).
- `ALGORITMO = "bosque"  # "arbol", "bosque" o "boosting"` y parámetros con su explicación y límites.
- `modelo = entrenar(ALGORITMO, max_depth=6, n_estimators=30)`.

### 7. ¿Es bueno mi gladiador? (5 min)
- `mostrar_metricas(...)`: acierto frente al 33 % del azar y frente al listón de la sección 4 (decir siempre la acción más común), matriz de confusión explicada («¿en qué acciones se equivoca?») e importancia de variables («¿en qué se fija?»).
- Si es un árbol pequeño, dibujarlo (`plot_tree`).
- `historial` para comparar intentos. Invitación a probar otro algoritmo o parámetros.

### 8. Enviar a la arena (5 min)
- `enviar_modelo(modelo, nombre="mi-bosque")` → mensaje de la API.
- Explicar el ciclo: enviar → probar en el sparring de la web → volver a entrenar si hace falta. Todos los modelos quedan en su biblioteca y en la web eligen cuál lucha.

## 5. `comprobar()`

- Un identificador por paso (`"duplicados"`, `"texto"`, `"imposibles"`, `"vacios"`, `"trampa"`, `"etiqueta"`, `"entradas"`, `"modelo"`).
- `"trampa"` es distinto: comprueba una respuesta de opción múltiple y, si falla, da la siguiente pista (sección 3.6).
- Compara con lo esperado sin revelar la solución: p. ej. «❌ Aún quedan 312 filas duplicadas. Pista: mira el método `drop_duplicates()`».
- Nunca lanza errores en rojo: siempre un mensaje en castellano.

## 6. Hecho cuando

- [ ] `Coliseo_solucion.ipynb` se ejecuta de principio a fin en Colab y en CI y su modelo llega a la API.
- [ ] Una persona que no ha programado lo sigue sin ayuda en ~35 min.
- [ ] `Coliseo.ipynb` está en el Drive del taller y su enlace está configurado en la web.
