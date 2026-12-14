# Contratos entre piezas — Coliseo

> Lo que conecta el dataset y el notebook (Jordi) con el motor y la web (Marc). **Cualquier cambio aquí se acuerda entre los dos** y se refleja a la vez en el código de ambos lados. Versión del contrato: **1**.

## 1. El CSV del dataset

Archivo público: `combates_coliseo.csv` (UTF-8, separador `,`, decimales con `.`, cabecera en la primera línea). Una fila = **un turno visto por un gladiador** (ver [dataset.md](dataset.md)).

Valores **limpios** esperados (el CSV publicado viene sucio a propósito; ver [dataset.md §5](dataset.md#5-suciedad)):

| Columna | Tipo | Valores limpios | ¿Entrada del modelo? |
|---|---|---|---|
| `id_combate` | entero | ≥ 1 | no |
| `turno` | entero | 1–40 | **sí** |
| `arena` | texto | `Capua`, `Pompeya`, `Roma`, `Cartago` | no (ruido) |
| `fecha` | fecha `AAAA-MM-DD` | — | no (ruido) |
| `gladiador` | texto | nombre del gladiador de esta fila | no (ruido) |
| `mi_arma` | texto | `espada`, `lanza`, `hacha`, `tridente` | **sí** |
| `mi_armadura` | texto | `ligera`, `media`, `pesada` | **sí** |
| `mi_fuerza` | entero | 0–40 | **sí** |
| `mi_velocidad` | entero | 0–40 (efectiva: arma + armadura + puntos) | **sí** |
| `mi_defensa` | entero | 0–40 | **sí** |
| `mi_vida_pct` | decimal | 0–100, vida al **empezar** el turno | **sí** |
| `rival_arma` | texto | las 4 armas o `ninguna` (león) | **sí** |
| `rival_armadura` | texto | las 3 armaduras o `ninguna` (león) | **sí** |
| `rival_fuerza` | entero | 0–40 | **sí** |
| `rival_velocidad` | entero | 0–40 | **sí** |
| `rival_defensa` | entero | 0–40 | **sí** |
| `rival_vida_pct` | decimal | 0–100 | **sí** |
| `rival_es_leon` | entero | `0` o `1` | **sí** |
| `rival_ult_1` | texto | `atacar`, `fuerte`, `defender`, `ninguna` (acción del rival el turno anterior) | **sí** |
| `rival_ult_2` | texto | ídem, hace 2 turnos | **sí** |
| `rival_ult_3` | texto | ídem, hace 3 turnos | **sí** |
| `mi_ult_1` | texto | mi acción el turno anterior | **sí** |
| `mi_ult_2` | texto | mi acción hace 2 turnos | **sí** |
| `mi_accion` | texto | `atacar`, `fuerte`, `defender` (lo que hice este turno) | **no** (fuga) |
| `accion_rival` | texto | `atacar`, `fuerte`, `defender` (lo que hizo el rival este turno) | **no** (de aquí sale la etiqueta) |
| `resultado_combate` | texto | `victoria`, `derrota`, `empate` (resultado final para este gladiador) | **no** (fuga) |

- Los porcentajes de vida van en escala **0–100**.
- `ninguna` en `rival_ult_*` / `mi_ult_*` cuando todavía no hay tantos turnos.
- El león no tiene filas propias: solo aparecen las filas del gladiador que lucha contra él.

### Etiqueta (la calcula el alumno)

```
accion_ganadora = CONTRA[accion_rival]
CONTRA = { "atacar": "defender", "fuerte": "atacar", "defender": "fuerte" }
```

## 2. Entradas del modelo (esquema fijo)

El modelo recibe **siempre** este vector de **46 columnas numéricas, en este orden exacto**. En el notebook lo construye `preparar_entradas(df)`; en la web, `construirEntradas(vista)` del motor. Ambas implementaciones deben producir el mismo vector para la misma situación (lo garantizan los tests de paridad, ver [calidad.md](calidad.md)).

| # | Columnas | Cómo se codifica |
|---|---|---|
| 1–10 | `mi_fuerza`, `mi_velocidad`, `mi_defensa`, `mi_vida_pct`, `rival_fuerza`, `rival_velocidad`, `rival_defensa`, `rival_vida_pct`, `turno`, `rival_es_leon` | número tal cual |
| 11–14 | `mi_arma_espada`, `mi_arma_lanza`, `mi_arma_hacha`, `mi_arma_tridente` | one-hot (0/1) |
| 15–17 | `mi_armadura_ligera`, `mi_armadura_media`, `mi_armadura_pesada` | one-hot |
| 18–22 | `rival_arma_espada`, `rival_arma_lanza`, `rival_arma_hacha`, `rival_arma_tridente`, `rival_arma_ninguna` | one-hot |
| 23–26 | `rival_armadura_ligera`, `rival_armadura_media`, `rival_armadura_pesada`, `rival_armadura_ninguna` | one-hot |
| 27–30 | `rival_ult_1_atacar`, `rival_ult_1_fuerte`, `rival_ult_1_defender`, `rival_ult_1_ninguna` | one-hot |
| 31–34 | `rival_ult_2_atacar`, `rival_ult_2_fuerte`, `rival_ult_2_defender`, `rival_ult_2_ninguna` | one-hot |
| 35–38 | `rival_ult_3_atacar`, `rival_ult_3_fuerte`, `rival_ult_3_defender`, `rival_ult_3_ninguna` | one-hot |
| 39–42 | `mi_ult_1_atacar`, `mi_ult_1_fuerte`, `mi_ult_1_defender`, `mi_ult_1_ninguna` | one-hot |
| 43–46 | `mi_ult_2_atacar`, `mi_ult_2_fuerte`, `mi_ult_2_defender`, `mi_ult_2_ninguna` | one-hot |

**Clases de salida, en este orden:** `["atacar", "fuerte", "defender"]`.

En la arena, el motor ejecuta la clase con mayor probabilidad; si está prohibida por fatiga, la siguiente ([logica-del-juego.md §5.2](logica-del-juego.md#52-salida)).

## 3. Formato JSON del modelo (`coliseo-modelo/1`)

```json
{
  "formato": "coliseo-modelo/1",
  "nombre": "bosque-profundo",
  "algoritmo": "bosque",
  "columnas": ["mi_fuerza", "mi_velocidad", "...las 46 en orden..."],
  "clases": ["atacar", "fuerte", "defender"],
  "arboles": [
    {
      "feature": [9, -1, -1],
      "umbral":  [0.5, 0, 0],
      "izq":     [1, -1, -1],
      "der":     [2, -1, -1],
      "valor":   [[0.4, 0.3, 0.3], [0.7, 0.2, 0.1], [0.1, 0.1, 0.8]]
    }
  ],
  "boosting": null,
  "metricas": { "acierto_test": 0.52, "filas_entrenamiento": 45000 },
  "parametros": { "n_estimators": 30, "max_depth": 6 }
}
```

| Campo | Significado |
|---|---|
| `algoritmo` | `arbol` (1 árbol), `bosque` (random forest) o `boosting` (gradient boosting) |
| `columnas` | Debe ser **idéntica** a la lista de §2 (mismo orden). Si no, la API rechaza el modelo. |
| `arboles[]` | Cada árbol en arrays paralelos por nodo, como `tree_` de scikit-learn: `feature` (índice de columna; `-1` = hoja), `umbral`, `izq`, `der` (índice del hijo; `-1` en hojas) y `valor` |
| Regla de recorrido | si `x[feature] <= umbral` → `izq`, si no → `der` (igual que scikit-learn) |
| `valor` en `arbol`/`bosque` | Probabilidades de las 3 clases en cada nodo (normalizadas, suman 1) |
| Predicción `arbol` | probabilidades de la hoja |
| Predicción `bosque` | media de las probabilidades de las hojas de todos los árboles |
| `boosting` | `{ "tasa_aprendizaje": 0.1, "inicial": [r0, r1, r2] }`. Los árboles van ordenados ronda a ronda y clase a clase (índice `ronda·3 + clase`) y `valor` es `[[v]]` (un número) |
| Predicción `boosting` | `raw[k] = inicial[k] + tasa · Σ valor_hoja(ronda, k)` y `probabilidades = softmax(raw)`. El exportador calcula `inicial` para que coincida con `predict_proba` de scikit-learn |
| `metricas`, `parametros` | Informativos (se muestran en la biblioteca) |

**Límites** (los aplica el notebook al entrenar y la API al recibir):

| Algoritmo | Límite |
|---|---|
| `arbol` | `max_depth` ≤ 8 |
| `bosque` | `n_estimators` ≤ 50 y `max_depth` ≤ 8 |
| `boosting` | `n_estimators` ≤ 100 y `max_depth` ≤ 3 |
| Todos | JSON ≤ 2 MB |

## 4. API para el notebook

Base: `https://<dominio-del-taller>/api/v1`. Todas las respuestas son JSON con un campo `mensaje` en castellano, pensado para mostrarse tal cual al alumno.

### `GET /equipo`

Comprueba el código de equipo al empezar el notebook.

- Cabecera: `X-Codigo-Equipo: LOBO-7342`
- `200` → `{ "equipo": "Lobos", "mensaje": "✅ Hola, equipo Lobos. ¡A por ello!" }`
- `401` → `{ "mensaje": "❌ Ese código de equipo no existe. Revísalo en la web." }`

### `POST /modelos`

Envía un modelo a la biblioteca del equipo.

- Cabeceras: `X-Codigo-Equipo`, `Content-Type: application/json`
- Cuerpo: el JSON de §3.

| Código | Cuándo | Ejemplo de `mensaje` |
|---|---|---|
| `201` | Guardado | `✅ Modelo #3 «bosque-profundo» recibido (Random Forest, acierto 52 %). Ve a la web para probarlo.` (además: `id`, `numero`, `nombre`) |
| `400` | JSON mal formado o campos que faltan | `❌ El modelo no tiene el formato esperado: falta «arboles».` |
| `401` | Código de equipo inválido | `❌ Ese código de equipo no existe.` |
| `403` | Envíos cerrados por la fase actual | `⛔ El mercado está cerrado: ya no se pueden enviar modelos.` |
| `413` | Más de 2 MB | `❌ El modelo es demasiado grande. Baja la profundidad o el número de árboles.` |
| `422` | Columnas distintas al esquema o límites superados | `❌ Las columnas no coinciden con las de la arena. Usa preparar_entradas().` |

- Cada envío crea un modelo nuevo en la biblioteca (`numero` secuencial por equipo). Nunca sobrescribe.
- Si `nombre` viene vacío, se genera uno: `#3 · Random Forest · 10:42`.

## 5. Código de equipo

- Formato `PALABRA-NNNN` en mayúsculas (p. ej. `LOBO-7342`), generado por el panel de admin.
- Sirve para entrar en la web y para la API del notebook. En la base de datos se guarda su hash (para comprobarlo) y el código cifrado con el secreto del servidor, para que el admin lo pueda volver a ver y copiar (acordado por Marc y Jordi el 14/12/2026).
