# Motor de combate — `@coliseo/motor`

> Responsable: **Marc**. Issue #16. Implementa [logica-del-juego.md](logica-del-juego.md) y [torneo.md](torneo.md), y evalúa modelos según [contratos.md](contratos.md).

## 1. Principios

- **TypeScript puro, sin dependencias.** Funciona igual en el navegador y en Node.
- **Única implementación de las reglas.** La usan la API (combates del sparring y del torneo, test oculto), la web (tipos y animación) y el generador del dataset.
- **Determinista**: misma entrada + misma semilla → mismo resultado, bit a bit.
- **Funciones puras**: nada de E/S, fechas ni `Math.random`.
- Todos los números *(ajustables)* en un único archivo `reglas.ts`.

## 2. Módulos

| Módulo | Contenido |
|---|---|
| `reglas.ts` | Constantes: vida, fórmulas de daño, armas, armaduras, matriz, fatiga, furia, límites de turnos, león |
| `tipos.ts` | `Arma`, `Armadura`, `Accion`, `Stats`, `Gladiador`, `VistaTurno`, `RegistroCombate`, `ModeloJson`… |
| `azar.ts` | Generador con semilla (p. ej. mulberry32) con orden de consumo documentado |
| `stats.ts` | `statsDe(arma, armadura, puntos)` → Fuerza, Velocidad efectiva y Defensa |
| `fatiga.ts` | Fatiga de cada acción, acciones permitidas y `elegirAccion(probabilidades, ultimas)` |
| `choque.ts` | `resolverChoque(a, b, azar)`: matriz de choques y cálculo de cada golpe |
| `combate.ts` | `simularCombate()` |
| `entradas.ts` | `COLUMNAS`, `construirEntradas(vista)` y `entradasDeFila(fila)` → vector de 46 columnas de [contratos.md §2](contratos.md#2-entradas-del-modelo-esquema-fijo) |
| `evaluador.ts` | `validarModelo(json)` y `predecir(json, x)` → probabilidades (árbol, bosque, boosting) |
| `nota.ts` | `notaEnTest(modelo, filas)` → acierto del modelo en el test oculto |
| `decisores.ts` | `decisorDeModelo(json)`, león, bots de sparring y personalidades del dataset |
| `forja.ts` | `validarEquipamiento(entrada, puntosTotales?)`: arma y armadura que existen y los puntos repartidos exactos (5 al forjar; 8 u 11 tras pasar de ronda). `validarPuntos(entrada, total)`: solo el reparto; lo usa también la API para los 3 puntos extra entre rondas |
| `sparring.ts` | `BOTS`, `gladiadorDeBot(bot, modeloDeReferencia?)`, `jugadasAcertadas(registro, lado)` y `resumenDe(registro, lado)` → resultado, vida final, turnos y aciertos vistos desde un lado |
| `torneo.ts` | Plan del torneo, emparejamientos, clasificación, cortes, orden de una ronda con sus desempates y ranking final |

## 3. API principal

```ts
type Accion = "atacar" | "fuerte" | "defender";

interface Gladiador {
  id: string;
  nombre: string;
  arma: Arma | null;           // null = león
  armadura: Armadura | null;
  puntos: { fuerza: number; velocidad: number; defensa: number };
  decisor: Decisor;
  esLeon?: boolean;
}

// Recibe lo que ve el gladiador y devuelve probabilidades por acción
type Decisor = (vista: VistaTurno, azar: Azar) => Record<Accion, number>;

function simularCombate(
  a: Gladiador,
  b: Gladiador,
  opciones: { semilla: number; vidaInicial?: number; maxTurnos?: number }
): RegistroCombate;

// Lo que ve cada gladiador al empezar el turno
interface VistaTurno {
  turno: number;               // empieza en 1
  yo: LadoVista;
  rival: LadoVista;
}
interface LadoVista {
  arma: Arma | null;           // null = león
  armadura: Armadura | null;
  stats: { fuerza: number; velocidad: number; defensa: number };
  vidaPct: number;             // 0–100, al empezar el turno
  esLeon: boolean;
  ultimas: Accion[];           // acciones anteriores, la más reciente primero
}

interface RegistroCombate {
  vidaInicial: { a: number; b: number };   // 200, o 300 si es el león
  turnos: Array<{
    turno: number;
    a: { accion: Accion; probabilidades: Record<Accion, number>; danioRecibido: number; vida: number; furia: boolean; fatiga: number };
    b: { /* igual */ };
  }>;
  resultado: "a" | "b" | "empate";
  motivo: "ko" | "limite" | "doble_ko";
}
```

- La elección de acción a partir de las probabilidades (más probable, saltando las prohibidas por fatiga) la hace el **motor**, no el decisor.
- `vidaInicial` permite el desempate a media vida.
- El registro tiene todo lo que necesita la animación: acciones, probabilidades («Atacar 70 %»), daño, vida, furia y fatiga.
- `vida` es la vida al **terminar** el turno; `furia` y `fatiga` son las que se aplicaron en ese turno.

### Orden de consumo del azar

Todo el azar de un combate sale de un único generador (mulberry32) creado con la semilla. En cada turno se consume en este orden:

1. el decisor de A (si usa azar)
2. el decisor de B (si usa azar)
3. el golpe de A, si lo hay (un valor)
4. el golpe de B, si lo hay (un valor)

El león y las personalidades consumen un valor para el ruido y, si salta el ruido, otro para elegir la acción (el Imprevisible, uno solo). Cambiar este orden cambia todos los combates: rompe los vectores dorados y obliga a regenerar el dataset.

### Decisiones de implementación

Detalles que [logica-del-juego.md](logica-del-juego.md) no concreta y que el motor resuelve así. **Pendientes de confirmar con Jordi**, porque afectan al dataset:

| Tema | Decisión |
|---|---|
| Redondeo | El daño de cada golpe se redondea al entero más cercano. La vida siempre es un entero. |
| Choque igual | Los dos golpes se aplican a la vez; «golpea primero» solo significa el +25 %. Por eso puede haber doble KO. |
| Defender fatigado | Al 80 %, el contraataque hace un 80 % y deja pasar el 20 % del daño del Atacar rival (ya con su fatiga, furia y la Defensa del que recibe). No cambia el Fuerte que recibe. |
| Furia | Se mira la vida al **empezar** el turno, sobre la vida inicial de ese combate (en un desempate a media vida, menos de 25 de 100). |
| % de vida | Sobre la vida inicial de cada uno en ese combate: el león, sobre 300. |
| Límite de turnos | Gana quien tiene más vida **en puntos**, no en %. Contra el león eso le favorece, porque empieza con 300. |
| Probabilidades empatadas | Se resuelven por el orden `atacar`, `fuerte`, `defender`. Un valor que no sea un número cuenta como el más bajo. |
| León en un desempate | Mantiene 1,5 veces la vida inicial del combate. |
| Defensa muy alta | La reducción nunca pasa del 100 %: con 50 o más de Defensa el daño es 0. Con los puntos del torneo el máximo real es 29 (58 %). |

## 4. Evaluador de modelos

- `validarModelo(json)` → `{ ok: true, modelo } | { ok: false, error, mensaje }`: comprueba el `formato`, que las `columnas` sean idénticas al esquema, que las `clases` estén en orden, la forma de los árboles (índices dentro de rango, sin ciclos) y los límites de [contratos.md §3](contratos.md#3-formato-json-del-modelo-coliseo-modelo1). Los mensajes, en castellano, son los que devuelve la API.
- `predecir(json, x)` implementa exactamente las reglas de predicción del contrato.
- `error` dice qué ha fallado, para que la API elija el código: `formato` (JSON mal formado o campos que faltan → `400`), `esquema` (columnas o clases distintas → `422`) y `limites` (demasiados árboles o demasiada profundidad → `422`). El tamaño máximo (`MAX_BYTES_MODELO`, 2 MB → `413`) lo comprueba la API antes de leer el JSON.
- Nunca lanza una excepción, llegue lo que llegue.
- Para descartar ciclos se exige que los hijos de un nodo tengan un índice mayor que el suyo, como en scikit-learn. La profundidad cuenta solo los nodos a los que se llega desde la raíz.
- En `arbol` y `bosque`, las probabilidades de cada hoja tienen que sumar 1 (margen 1e-6).
- `predecir(json, x)` implementa exactamente las reglas de predicción del contrato y espera un modelo ya validado.
- `notaEnTest(modelo, filas)` evalúa el modelo con filas limpias del test oculto: un acierto es que su acción más probable sea `CONTRA[accion_rival]`. Devuelve `{ aciertos, total, acierto }`.
- **Paridad con scikit-learn**: los fixtures exportados desde Python deben dar las mismas probabilidades (tolerancia 1e-9). Ver [calidad.md](calidad.md).

### Estado de la paridad

Los fixtures `packages/motor/test/fixtures/paridad-*.json` los genera `notebook/generar_paridad.py` con el código de ayuda del notebook y los **datos limpios del taller** (50 filas reales, con filas contra el león y del primer turno):

- `paridad-{arbol,bosque,boosting}.json`: un modelo exportado con `exportar_modelo()` y lo que da `predict_proba` para las 50 filas. `predecir()` da lo mismo (tolerancia 1e-9).
- `paridad-entradas.json`: las 50 filas tal como las lee el servidor del CSV (texto) y lo que da `preparar_entradas()`. `entradasDeFila()` da exactamente el mismo vector.

Si cambia el exportador, `preparar_entradas` o el CSV, se regeneran con `cd notebook && uv run python generar_paridad.py`. Dos cosas que hace `exportar_modelo` para que coincida:

1. scikit-learn ordena las clases alfabéticamente (`atacar`, `defender`, `fuerte`) y el contrato pide `atacar`, `fuerte`, `defender`. Hay que reordenar las probabilidades de cada nodo y, en el boosting, los árboles de cada ronda.
2. En el boosting, `inicial` es la predicción en bruto inicial del modelo, también reordenada. Se calcula con funciones públicas (lo que da `decision_function` menos lo que suman los árboles), para no depender de `_raw_predict_init`, que es interna de scikit-learn y podría cambiar en la versión de Colab.

## 5. Bots, león y personalidades

| Decisor | Uso |
|---|---|
| `leon()` | Ciclo Atacar → Atacar → Fuerte con un 15 % de ruido |
| `botFacil()` | Personalidad Agresivo sin ruido: muy predecible |
| `botMedio()` | Personalidad Prudente con ruido |
| `botDificil()` | El modelo de los profes: un boosting de 100 árboles entrenado con los datos limpios. Lo genera `notebook/generar_referencia.py` en `apps/web/src/servidor/modelo-de-referencia.json` |
| `personalidad(tipo, { ruido? })` | Las 5 personalidades del dataset ([dataset.md §4](dataset.md#4-gladiadores-históricos-personalidades)) |

Con qué luchan los bots de sparring (`SPARRING` en `reglas.ts`, ajustable). Cada uno tiene los puntos de una ronda del torneo: el fácil acaba de forjar (5), el medio ha pasado la ronda 1 (8) y el difícil es un finalista (11). El león usa sus propios stats.

| Bot | Juega con | Arma + armadura | Puntos (F / V / D) | Stats |
|---|---|---|---|---|
| Fácil | Agresivo sin ruido | Espada + Ligera | 5 / 0 / 0 | 15 / 15 / 3 |
| Medio | Prudente con ruido | Espada + Media | 3 / 3 / 2 | 13 / 14 / 10 |
| Difícil | El modelo de los profes | Espada + Pesada | 4 / 4 / 3 | 14 / 11 / 17 |

**Bot fácil con armadura ligera** (14/12/2026). Al subir el límite a 100 turnos, un modelo que defiende mucho ya no le ganaba a los puntos con armadura ligera, y el Agresivo acababa tumbándolo (con un modelo de alumno, solo el 28 % de victorias con Espada + Ligera). Con Espada + Ligera y los puntos en fuerza, que casi no usa porque ataca siempre, le ganan el 100 % de las veces los 7 modelos probados.

Con las reglas del reequilibrio (14/12/2026), medido con 7 modelos (los 3 de `equilibrio.test.ts` y 4 como los de los alumnos), las 12 combinaciones y 4 repartos: fácil 100 %, medio 90 %, difícil 44 % y león 99 % (al azar: 66 %, 28 %, 9 % y 0 %). Desde que el león pega el doble (14/12/2026), le ganan el 80 % con 12 modelos como los de los alumnos ([logica-del-juego.md §6](logica-del-juego.md#6-el-león)).

**Equilibrio** (antes del reequilibrio del 14/12/2026). Se ha medido con 12 modelos como los de los alumnos (árbol, bosque y boosting con varios parámetros, con datos limpios y sucios), con las 12 combinaciones de arma y armadura y 4 repartos de puntos. El porcentaje es de combates ganados:

| Rival | Con un modelo | Eligiendo al azar |
|---|---|---|
| Bot fácil | 94 % | 72 % |
| Bot medio | 76 % | 32 % |
| Bot difícil | 36 % | 15 % |
| León | 95 % | 4 % |

- Con todos los modelos hay alguna forja que le gana al difícil.
- El medio era el **Calculador**, que juega lo que contrarresta la última acción del rival. Como el motor ejecuta siempre la acción más probable, los modelos son previsibles (por ejemplo, defienden mucho) y el Calculador les ganaba casi siempre: solo un 12 % de victorias, frente a un 71 % eligiendo al azar. El difícil provisional, un árbol escrito a mano que hacía lo mismo sin ruido, ganaba al 98 % de los modelos.
- `apps/web/src/servidor/equilibrio.test.ts` comprueba con dos modelos de alumno y el de los profes que los bots van de más fácil a más difícil y que tener un modelo es mejor que jugar al azar. Si falla al cambiar las reglas o los bots, hay que volver a medir y ajustar `SPARRING`.

Todos devuelven toda la probabilidad en una acción y respetan la fatiga. Cómo se ha concretado cada patrón (los umbrales están en `reglas.ts`, en `PERSONALIDAD`; **pendiente de confirmar con Jordi**):

| Personalidad | Sin ruido hace |
|---|---|
| Agresivo | Atacar. Si el rival tiene menos del 30 % de vida, Fuerte (y Atacar cuando no puede repetirlo). |
| Bruto | Fuerte en el primer turno y después de Atacar; Atacar después de Fuerte o de Defender. Con menos del 30 % de vida, Fuerte siempre que puede. |
| Prudente | Defender si tiene menos del 50 % de vida o si la última acción del rival fue Fuerte; si no, Atacar. Tras defender dos veces, Atacar. |
| Calculador | Lo que contrarresta la última acción del rival (Atacar en el primer turno). «Repetir lo que funcionó» y «contrarrestar si perdió» son la misma jugada, así que el patrón se reduce a esa. |
| Imprevisible | Una acción al azar entre las permitidas, siempre. |

El ruido (25 %; 15 % en el león) sustituye la decisión por una acción al azar **entre las permitidas**.

## 6. Torneo

Funciones puras usadas por la API ([torneo.md](torneo.md)):

- `planDelTorneo(equipos)` → las rondas que se juegan, con sus participantes, subrondas, puntos libres y si hay león.
- `emparejar(ids, azar, { leon, yaConLeon })` → parejas aleatorias; con número impar, el que sobra contra el león (`b: null`) o, sin león, descansa. `yaConLeon` son los que ya lo han tenido en la ronda (uno por combate): el león le toca a uno de los que menos veces lo han tenido.
- `clasificar(ids, resultados)` → puntos 3/1/0 por ronda, ordenada por puntos.
- `cortes(clasificacion, plazas)` → quién pasa y qué empate hay que resolver con desempate.
- `todosContraTodos(ids)` → los combates de un desempate (uno si son dos; mini-liga si son más).
- `calendarioTriangular(ids)` → las 3 subrondas de la final.
- `gruposEmpatados(clasificacion)` → empates del podio que necesitan desempate.
- `ordenDeRonda(ids, resultados, tandas, { plazas })` → el orden de una ronda teniendo en cuenta las tandas de desempate ya jugadas, y los grupos de empatados que todavía tienen que desempatar (`pendientes`). Con `plazas: "todas"` (la final) importan todos los puestos; con un número, solo el empate que cae en el corte. Es la que usa la API para saber si hay que lanzar un desempate y quién pasa.
- `rankingFinal(ordenes)` → ranking completo: el podio y después quien llegó más lejos.
- `plazasRonda2(n)`.

Casos que [torneo.md](torneo.md) no concreta y que se han resuelto así (**pendientes de confirmar**):

| Caso | Decisión |
|---|---|
| 2 equipos | Final directa: tres combates entre los dos, alternando el lado, con la puntuación 3/1/0. |
| Se salta la ronda 2 (4–6 equipos) | La final se juega con +3 puntos libres, no +6: se suman 3 por cada ronda superada. |
| Empate en el corte | Los empatados juegan todos contra todos a media vida solo por las plazas que quedan. Si sigue habiendo empate, se repite entre los que siguen empatados, con otra semilla (la repetición la hace la API, que es quien lanza los combates). |
| Orden entre empatados sin plaza en juego | El de la lista de equipos que recibe `clasificar`. |
| Empate que no se rompe | Como mucho se juegan 3 tandas de desempate por un mismo empate (`TORNEO.maxDesempates`). Si sigue, queda por delante quien acabó la última tanda con más vida y, si también empatan, decide un sorteo fijado por la semilla de esos combates (siempre sale lo mismo). Así el torneo no se puede quedar atascado. |
| Puntos de los desempates | No suman en la clasificación de la ronda: solo ordenan a los empatados. |

## 7. Hecho cuando

- [x] Tests unitarios de cada regla de [logica-del-juego.md](logica-del-juego.md) (TDD).
- [x] Vectores dorados: combates con semilla fija cuyo registro completo se compara con uno guardado (`packages/motor/test/dorados/`). Si se cambia una regla a propósito, se regeneran con `pnpm --filter @coliseo/motor test -u`.
- [ ] Paridad del evaluador con scikit-learn para los 3 algoritmos. Comprobada con fixtures provisionales; falta repetirla con los del notebook (#12).
- [x] Publicado como paquete del workspace e importable desde `apps/web` y `packages/dataset`.
