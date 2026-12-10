# Dataset — Coliseo

> Responsable: **Jordi**. Issues #7 y #8. Columnas y formato: [contratos.md §1](contratos.md#1-el-csv-del-dataset). Reglas que simula: [logica-del-juego.md](logica-del-juego.md).

## 1. Objetivo

Un CSV de combates históricos que:

- Contenga **patrones que se puedan aprender**: un modelo bien entrenado anticipa al rival mucho mejor que el azar (33 %).
- Esté **sucio a propósito** con problemas clásicos, de forma que con los datos sucios se saque una conclusión falsa (la trampa) y limpiar mejore el modelo en la arena.
- Se pueda trabajar cómodamente en Colab por alumnos que nunca han programado.

## 2. Cómo se genera

- Script en **`packages/dataset`** (Node + TypeScript) que **importa `@coliseo/motor`**: los combates se simulan con las mismas reglas que la arena. Nunca se reimplementan reglas en el generador.
- Comandos previstos:
  - `pnpm --filter dataset generar` → genera los archivos de §7.
  - `pnpm --filter dataset validar` → comprueba los criterios de §8.
- **Semilla fija** para el CSV público (reproducible). El test oculto usa **otra semilla secreta** (variable de entorno, nunca en el repo).

## 3. Tamaño y composición

| Elemento | Valor |
|---|---|
| Combates | ~1.000: ~900 entre gladiadores + ~100 contra el león |
| Filas | ~60.000 (cada turno genera 2 filas en combates entre gladiadores y 1 en combates contra el león) |
| Turnos por combate | los que dure según el motor (objetivo 25–40) |
| Armas y armaduras | sorteadas de forma uniforme |
| Puntos libres | 5 repartidos al azar; algunos gladiadores con +3 o +6 extra (los que «pasaron de ronda») |
| `arena`, `fecha`, `gladiador` | ruido: valores aleatorios sin relación con el resultado |

## 4. Gladiadores históricos: personalidades

Cada gladiador histórico tiene una **personalidad oculta** que decide su acción en cada turno. La personalidad **no aparece en el CSV**, pero se refleja en cosas que sí se ven (equipo, vida, últimas acciones); eso es lo que el modelo debe aprender a leer.

| Personalidad | % | Equipo preferido | Patrón |
|---|---|---|---|
| **Agresivo** | 30 % | Lanza / Ligera | Ataca casi siempre; usa el Fuerte cuando el rival tiene < 30 % de vida; rara vez defiende |
| **Bruto** | 20 % | Hacha / Pesada | Alterna Fuerte y Atacar («Fuerte cada dos turnos»); con poca vida, Fuerte siempre que puede |
| **Prudente** | 20 % | Tridente / Media o Pesada | Defiende cuando su vida < 50 % o tras recibir un Fuerte; ataca después de defender dos veces |
| **Calculador** | 15 % | Espada / Media | Repite la acción que le funcionó el turno anterior; si perdió, juega lo que contrarresta la última acción del rival |
| **Imprevisible** | 15 % | cualquiera | Casi al azar |

- El «equipo preferido» se cumple con un **60 %** de probabilidad; si no, equipo al azar. Así el equipo da pistas pero no lo delata todo.
- **Ruido**: cada decisión se sustituye por una acción al azar con un **25 %** de probabilidad (50 % en el Imprevisible).
- Las decisiones **siempre respetan la fatiga** del motor (Fuerte no repetido, Defender máx. 2 seguidos).
- Combates contra el león: el gladiador histórico juega con su personalidad; el león sigue su ciclo (ver [logica-del-juego.md §6](logica-del-juego.md#6-el-león)). Así el modelo puede aprender el patrón del león con `rival_es_leon` y `rival_ult_*`.

Los porcentajes y patrones son *(ajustables)* con la validación de §8.

## 5. Suciedad

Se parte del dataset limpio y se ensucia. Porcentajes *(ajustables)*:

| Problema | Dónde | Cuánto | Cómo se arregla en el notebook |
|---|---|---|---|
| **Combates duplicados** | todas las filas de un combate repetidas | ~4 % de los combates (**sesgado**, ver la trampa) | `drop_duplicates()` |
| **Texto inconsistente** | `mi_arma`, `rival_arma`, `mi_armadura`, `rival_armadura` | ~15 % de los valores: `Hacha`, ` hacha`, `HACHA `, `hacha.` | `str.strip().str.lower()` y quitar el punto |
| **Texto inconsistente** | `accion_rival` | ~5 %: `Atacar`, `ATACAR ` | igual |
| **Valores vacíos** | `mi_vida_pct`, `rival_vida_pct`, `rival_velocidad` | ~3 % cada una | rellenar con la mediana o eliminar filas |
| **Valores vacíos** | `accion_rival` | ~1 % | eliminar (sin ella no hay etiqueta) |
| **Valores imposibles** | `mi_vida_pct` (250, −10), `mi_fuerza` (999), `turno` (0) | ~0,5 % | filtrar por los rangos de [contratos.md](contratos.md) |

### La trampa

Los combates duplicados se eligen sobre todo entre **combates ganados por gladiadores con hacha**. Con los datos sucios, la gráfica «% de victorias por arma» (a partir de `mi_arma` y `resultado_combate`) dice que **la hacha es la mejor arma**. Tras limpiar, la ventaja desaparece y gana otra (la que sea mejor según el motor).

Lección para los alumnos: **si no limpias, eliges mal el arma en la forja y entrenas un modelo peor**.

## 6. Requisitos de las filas

- Cada fila se construye con la vista del turno de [contratos.md §1](contratos.md#1-el-csv-del-dataset): vida al **empezar** el turno, últimas acciones **antes** de este turno.
- `mi_accion` y `accion_rival` son las acciones **de este turno**.
- `resultado_combate` es el resultado final del combate para el gladiador de la fila.

## 7. Archivos que produce

| Archivo | Contenido | Dónde va |
|---|---|---|
| `combates_coliseo.csv` | Dataset **sucio** para los alumnos | Público: `apps/web/public/datos/combates_coliseo.csv` (la web lo sirve en `/datos/combates_coliseo.csv`) |
| `combates_limpio.csv` | El mismo dataset sin ensuciar (referencia y tests) | `packages/dataset/salida/` (fuera de la web) |
| `test_oculto.csv` | ~200 combates limpios con **otra semilla secreta**, para evaluar los modelos recibidos | **Nunca en el repo.** Se sube al Storage privado de Supabase (ver [despliegue.md](despliegue.md)) |

## 8. Validación (criterios para dar el dataset por bueno)

`pnpm --filter dataset validar` (con apoyo de un script Python que entrena usando el mismo código de ayuda del notebook):

1. **Aprendible**: un random forest entrenado con datos limpios acierta **≥ 45 %** en test (azar = 33 %).
2. **Limpiar importa**: el modelo limpio gana **> 60 %** de 1.000 combates contra el modelo sucio en el motor real, con el mismo equipo.
3. **La trampa funciona**: con datos sucios la hacha tiene el % de victorias más alto; con datos limpios no.
4. **Equilibrio**: ninguna combinación arma + armadura gana más del 65 % de sus combates.
5. **Duración**: mediana entre 25 y 40 turnos.
6. **León**: un buen modelo le gana al menos el 40 % de las veces; uno al azar, menos del 20 %.

Si un criterio falla, se ajustan los valores *(ajustables)* de [logica-del-juego.md](logica-del-juego.md) o de este documento, y se anota el cambio.
