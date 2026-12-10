# Dataset — Coliseo

> Responsable: **Marc** desde el 10/12 (el generador lo escribió Jordi). Issues #7 y #8. Columnas y formato: [contratos.md §1](contratos.md#1-el-csv-del-dataset). Reglas que simula: [logica-del-juego.md](logica-del-juego.md).

## 1. Objetivo

Un CSV de combates históricos que:

- Contenga **patrones que se puedan aprender**: un modelo bien entrenado anticipa al rival mucho mejor que el azar (33 %).
- Esté **sucio a propósito** con problemas clásicos, de forma que con los datos sucios se saque una conclusión falsa (la trampa) y limpiar mejore el modelo en la arena.
- Se pueda trabajar cómodamente en Colab por alumnos que nunca han programado.

## 2. Cómo se genera

- Script en **`packages/dataset`** (Node + TypeScript) que **importa `@coliseo/motor`**: los combates se simulan con las mismas reglas que la arena. Nunca se reimplementan reglas en el generador.
- Comandos previstos:
  - `pnpm --filter dataset generar` → genera `combates_limpio.csv` y `combates_coliseo.csv` (§7).
  - `SEMILLA_SECRETA=… pnpm --filter dataset generar:oculto` → genera `test_oculto.csv` en `packages/dataset/salida/` (ignorado por git).
  - `pnpm --filter dataset validar` → comprueba los criterios de §8 y termina con error si alguno falla. Regenera el dataset con las mismas semillas que `generar` (sale idéntico). De momento comprueba el 3, el 4 y el 5; el 1, el 2 y el 6 necesitan modelos entrenados y salen como pendientes.
- **Semilla fija** para el CSV público (reproducible). El test oculto usa **otra semilla secreta** (variable de entorno, nunca en el repo).

## 3. Tamaño y composición

| Elemento | Valor |
|---|---|
| Combates | ~1.000: ~900 entre gladiadores + ~100 contra el león |
| Filas | ~50.000 limpias y ~56.000 en el CSV publicado, por los duplicados (cada turno genera 2 filas en combates entre gladiadores y 1 en combates contra el león) |
| Turnos por combate | los que dure según el motor (objetivo 25–40) |
| Armas y armaduras | sorteadas de forma uniforme |
| Puntos libres | 5 repartidos al azar, de uno en uno; algunos gladiadores con +3 o +6 extra (los que «pasaron de ronda»): 70 % sin extra, 20 % +3, 10 % +6 *(ajustable)* |
| `arena`, `fecha`, `gladiador` | ruido: valores aleatorios sin relación con el resultado. `fecha` es un día de 2025; `gladiador`, un nombre romano. Los dos gladiadores de un combate nunca se llaman igual (si coinciden, el segundo es «II») |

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

Se parte del dataset limpio y se ensucia (`packages/dataset/src/embrutar.ts`).

Los alumnos **nunca han limpiado un dataset ni saben para qué se hace**. Por eso hay solo **4 problemas**, cada uno con una historia que se entiende sin saber nada y **una sola forma de arreglarlo**. Porcentajes *(ajustables)*:

| Problema | La historia para clase | Dónde | Cuánto | Cómo se arregla en el notebook |
|---|---|---|---|---|
| **Combates duplicados** | «Un escriba apuntó dos veces algunos combates» | todas las filas de un combate, repetidas justo después del original | ~13 % de los combates (**sesgado**, ver la trampa) | `drop_duplicates()` |
| **Texto desigual** | «Unos escribían `hacha`, otros `HACHA ` o `Hacha`: el ordenador cree que son armas distintas» | `mi_arma`, `rival_arma`, `mi_armadura`, `rival_armadura` | ~15 % de los valores: `Hacha`, ` hacha`, `HACHA `, `HACHA` (solo mayúsculas y espacios) | `.str.strip().str.lower()` |
| **Valores vacíos** | «El escriba se olvidó de apuntar» | `mi_vida_pct`, `rival_vida_pct`, `rival_velocidad` | ~3 % cada una | rellenar con la mediana («el valor típico») |
| **Valores vacíos** | «Sin saber qué hizo el rival, no podemos aprender de ese turno» | `accion_rival` | ~1 % | eliminar esas filas |
| **Valores imposibles** | «Una vida del 250 % o una fuerza de 999 no pueden existir» | `mi_vida_pct` (250, −10), `mi_fuerza` (999) | ~0,5 % de las filas | filtrar por rangos: vida 0–100, fuerza 0–40 |

Simplificado el 10/12: se quitaron la variante con punto (`hacha.`), el texto desigual en `accion_rival` y el `turno` 0, porque complicaban sin enseñar nada nuevo.

### Datos desbalanceados (no es suciedad, pero se explica)

Algunas acciones son mucho más frecuentes que otras (p. ej. hay muchos Agresivos que atacan). Por eso la etiqueta está **desbalanceada**: un modelo que dijera siempre la acción más común ya acertaría bastante más del 33 %. En el notebook se enseña ese porcentaje como **el listón a superar** ([notebook.md](notebook.md), secciones 4 y 7).

### La trampa

Los combates duplicados se eligen sobre todo (**85 %** *(ajustable)*) entre **combates ganados por gladiadores con hacha**. Con los datos sucios, la gráfica «% de victorias por arma» (a partir de `mi_arma` y `resultado_combate`) dice que **la hacha es la mejor arma**. Tras limpiar, la ventaja desaparece y gana otra (la que sea mejor según el motor).

Lección para los alumnos: **si no limpias, eliges mal el arma en la forja y entrenas un modelo peor**.

**Se tiene que ver, pero no ser obvia.** Los alumnos tienen que pensar un poco para descubrirla (cómo se presenta en el notebook: [notebook.md §4, sección 3](notebook.md#3-limpiar-y-descubrir-la-trampa-19-min)). Por eso:

- El 15 % de los duplicados **no** son de hacha: no basta con ver «todos los repetidos son de hacha».
- La ventaja de la hacha con datos sucios es **visible pero moderada** (unos 3–10 puntos sobre la segunda arma *(ajustable)*): parece una conclusión razonable, no un error evidente.
- Tras limpiar, la hacha **no** se hunde a la última: simplemente deja de ser la mejor.

**Valores del 10/12** (armas nuevas, [logica-del-juego.md §2.3](logica-del-juego.md#23-armas)). Con el 4 % de combates duplicados de antes, la hacha quedaba segunda (46,2 % frente al 48,0 % de la lanza) y la trampa no engañaba. Con el **13 %** (130 combates, 111 ganados con hacha):

| Arma | Sucio (texto arreglado) | Limpio |
|---|---|---|
| Hacha | **52,1 %** | 43,4 % |
| Lanza | 46,4 % | **48,2 %** |
| Tridente | 42,5 % | 45,0 % |
| Espada | 38,0 % | 40,8 % |

La ventaja de la hacha en sucio es de 5,7 puntos; con otras semillas de suciedad queda entre 4,3 y 5,7. El test `publico.test.ts` comprueba este criterio, y los de equilibrio y duración, en cada ejecución de la CI: si un cambio de reglas rompe la trampa, hay que volver a ajustar `SUCIEDAD.duplicados` en `packages/dataset/src/embrutar.ts`.
- Los alumnos arreglan el texto **antes** que los duplicados, para que la primera gráfica salga limpia y convenza. Las copias siguen siendo idénticas después de arreglar el texto (lo comprueba un test).

## 6. Requisitos de las filas

- Cada fila se construye con la vista del turno de [contratos.md §1](contratos.md#1-el-csv-del-dataset): vida al **empezar** el turno, últimas acciones **antes** de este turno.
- `mi_accion` y `accion_rival` son las acciones **de este turno**.
- `resultado_combate` es el resultado final del combate para el gladiador de la fila.
- Las filas salen de **la vista que el motor enseña a cada decisor**: se apunta tal cual, no se recalcula. Así el CSV tiene lo mismo que recibirá el modelo en la arena (lo comprueba un test con `construirEntradas`).
- En un combate entre gladiadores, cada turno da dos filas: primero la de A y después la de B.
- `mi_vida_pct` y `rival_vida_pct` van con **un decimal**. La vida de un gladiador (sobre 200) ya sale así, pero la del león (sobre 300) daría valores como `33.333333333333336`.

## 7. Archivos que produce

| Archivo | Contenido | Dónde va |
|---|---|---|
| `combates_coliseo.csv` | Dataset **sucio** para los alumnos (56.304 filas, 8,3 MB) | Público y **subido al repo**: `apps/web/public/datos/combates_coliseo.csv` (la web lo sirve en `/datos/combates_coliseo.csv`). Un test comprueba que es idéntico al que da el generador: si cambian las reglas o la suciedad, hay que volver a generarlo y subirlo |
| `combates_limpio.csv` | El mismo dataset sin ensuciar (referencia y tests) | `packages/dataset/salida/` (fuera de la web) |
| `test_oculto.csv` | ~200 combates limpios con **otra semilla secreta**, para evaluar los modelos recibidos | **Nunca en el repo.** Se sube al Storage privado de Supabase (ver [despliegue.md](despliegue.md)) |

Mientras la web no esté desplegada, el notebook puede leer el CSV público desde GitHub:
`https://raw.githubusercontent.com/marcasanova/coliseo-workshop/develop/apps/web/public/datos/combates_coliseo.csv`

## 8. Validación (criterios para dar el dataset por bueno)

`pnpm --filter dataset validar` (con apoyo de un script Python que entrena usando el mismo código de ayuda del notebook):

1. **Aprendible**: un random forest entrenado con datos limpios acierta **≥ 45 %** en test (azar = 33 %) y claramente más que el listón de decir siempre la acción más común.
2. **Limpiar importa**: el modelo limpio gana **> 60 %** de 1.000 combates contra el modelo sucio en el motor real, con el mismo equipo.
3. **La trampa funciona sin ser obvia**: con datos sucios (texto ya arreglado) la hacha tiene el % de victorias más alto, entre 3 y 10 puntos por encima de la segunda; con datos limpios no es la primera ni la última.
4. **Equilibrio**: ninguna combinación arma + armadura gana más del 65 % de sus combates.
5. **Duración**: mediana entre 25 y 40 turnos.
6. **León**: un buen modelo le gana al menos el 40 % de las veces; uno al azar, menos del 20 %.

Los criterios 3, 4 y 5 están también como tests (`packages/dataset/test/publico.test.ts`). Cómo se mide cada uno en `validar`:

- **3**: contando **filas**, como la gráfica del notebook (`mi_arma` y `resultado_combate`). «Sucio» es el CSV publicado con el texto ya arreglado (`strip` + `lower`) y todavía con los duplicados.
- **4**: contando **combates** (cada gladiador una vez por combate), sin los combates contra el león.
- **5**: con los turnos de todos los combates, también los del león.

Si un criterio falla, se ajustan los valores *(ajustables)* de [logica-del-juego.md](logica-del-juego.md) o de este documento, y se anota el cambio.
