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

interface RegistroCombate {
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
| `personalidad(tipo)` | Las 5 personalidades del dataset ([dataset.md §4](dataset.md#4-gladiadores-históricos-personalidades)) |

## 6. Torneo

Funciones puras usadas por la API ([torneo.md](torneo.md)):

- `emparejar(ids, azar, { leon })` → parejas aleatorias; con número impar, el que sobra contra el león (salvo en la final).
- `clasificar(resultados)` → puntos 3/1/0 por ronda.
- `cortes(clasificacion, plazas)` → quién pasa y qué empates hay que resolver con desempate.
- `calendarioTriangular(ids)` → los 3 combates de la final.
- `plazasRonda2(n)` y reglas para pocos equipos.

## 7. Hecho cuando

- [ ] Tests unitarios de cada regla de [logica-del-juego.md](logica-del-juego.md) (TDD).
- [ ] Vectores dorados: combates con semilla fija cuyo registro completo se compara con uno guardado.
- [ ] Paridad del evaluador con scikit-learn para los 3 algoritmos.
- [ ] Publicado como paquete del workspace e importable desde `apps/web` y `packages/dataset`.
