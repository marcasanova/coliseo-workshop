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
| `entradas.ts` | `construirEntradas(vista)` → vector de 46 columnas de [contratos.md §2](contratos.md#2-entradas-del-modelo-esquema-fijo) |
| `evaluador.ts` | `validarModelo(json)` y `predecir(json, x)` → probabilidades (árbol, bosque, boosting) |
| `decisores.ts` | `decisorDeModelo(json)`, león, bots de sparring y personalidades del dataset |
| `torneo.ts` | Emparejamientos, clasificación, cortes, desempates y bonus |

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

- `validarModelo(json)` → `{ ok: true } | { ok: false, mensaje }`: comprueba el `formato`, que las `columnas` sean idénticas al esquema, que las `clases` estén en orden, la forma de los árboles (índices dentro de rango, sin ciclos) y los límites de [contratos.md §3](contratos.md#3-formato-json-del-modelo-coliseo-modelo1). Los mensajes, en castellano, son los que devuelve la API.
- `predecir(json, x)` implementa exactamente las reglas de predicción del contrato.
- **Paridad con scikit-learn**: los fixtures exportados desde Python deben dar las mismas probabilidades (tolerancia 1e-9). Ver [calidad.md](calidad.md).

## 5. Bots, león y personalidades

| Decisor | Uso |
|---|---|
| `leon()` | Ciclo Atacar → Atacar → Fuerte con un 15 % de ruido |
| `botFacil()` | Personalidad Agresivo sin ruido: muy predecible |
| `botMedio()` | Personalidad Calculador con ruido |
| `botDificil()` | Un modelo de referencia entrenado por nosotros con datos limpios (JSON en los fixtures) |
| `personalidad(tipo, { ruido? })` | Las 5 personalidades del dataset ([dataset.md §4](dataset.md#4-gladiadores-históricos-personalidades)) |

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

- `emparejar(ids, azar, { leon })` → parejas aleatorias; con número impar, el que sobra contra el león (salvo en la final).
- `clasificar(resultados)` → puntos 3/1/0 por ronda.
- `cortes(clasificacion, plazas)` → quién pasa y qué empates hay que resolver con desempate.
- `calendarioTriangular(ids)` → los 3 combates de la final.
- `plazasRonda2(n)` y reglas para pocos equipos.

## 7. Hecho cuando

- [x] Tests unitarios de cada regla de [logica-del-juego.md](logica-del-juego.md) (TDD).
- [x] Vectores dorados: combates con semilla fija cuyo registro completo se compara con uno guardado (`packages/motor/test/dorados/`). Si se cambia una regla a propósito, se regeneran con `pnpm --filter @coliseo/motor test -u`.
- [ ] Paridad del evaluador con scikit-learn para los 3 algoritmos.
- [x] Publicado como paquete del workspace e importable desde `apps/web` y `packages/dataset`.
