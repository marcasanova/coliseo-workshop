# Calidad y tests — Coliseo

> Aplica a todo el repo. Desarrollo con **TDD**: primero el test que falla, luego el código mínimo que lo pasa, luego refactorizar.

## 1. Pirámide de tests

| Nivel | Qué cubre | Herramienta | Dónde |
|---|---|---|---|
| **Unitarios** | Reglas del motor, evaluador, torneo, validaciones, componentes de UI | Vitest (+ Testing Library para React) | `packages/motor`, `apps/web` |
| **Unitarios (Python)** | Código de ayuda del notebook: `preparar_entradas`, `entrenar`, `exportar_modelo`, `comprobar` | pytest | `notebook/tests` |
| **Integración** | Route handlers contra una Supabase local; generador del dataset con el motor; paridad Python ↔ TS | Vitest + Supabase CLI (Docker), pytest | `apps/web`, `packages/dataset`, `notebook` |
| **End-to-end** | Recorridos completos en el navegador y ejecución del notebook contra la API | Playwright, nbclient | `apps/web/e2e`, `notebook/tests` |

## 2. Qué se prueba como mínimo

### Motor (`packages/motor`)
- Cada regla de [logica-del-juego.md](logica-del-juego.md): stats por arma/armadura/puntos, daño por acción, las 9 casillas de la matriz, bonus de velocidad en choques iguales, Defensa, fatiga (80/60 %, Fuerte prohibido, Defender máx. 2), furia, azar dentro de ±15 %, KO, doble KO, límite de turnos y empate.
- Acción prohibida → siguiente más probable.
- León: ciclo y stats.
- **Vectores dorados**: registros completos de combates con semilla fija guardados en fixtures; cualquier cambio de reglas los rompe a propósito.
- Torneo: emparejamientos con N par e impar, león solo en las rondas 1 y 2, triangular, cortes, desempates, reglas para pocos equipos.

### Paridad del modelo (la frontera entre Jordi y Marc)
1. `notebook/generar_paridad.py` entrena un árbol, un bosque y un boosting pequeños **con los datos limpios del taller**, los exporta con `exportar_modelo` y guarda en `packages/motor/test/fixtures/` el JSON + 50 filas reales (con filas del león y del primer turno) + las probabilidades de `predict_proba`. En Python, `notebook/tests/test_exportar.py` comprueba lo mismo con un recorrido escrito aparte del exportador.
2. Los tests del motor cargan esos fixtures y comprueban que `predecir()` da las mismas probabilidades (tolerancia 1e-9).
3. Además, para las mismas filas del CSV, `preparar_entradas()` (Python) y `construirEntradas()` (TS) producen el mismo vector.

### Dataset (`packages/dataset`)
- Las filas cumplen el contrato una vez limpias.
- Los criterios de validación de [dataset.md §8](dataset.md#8-validación-criterios-para-dar-el-dataset-por-bueno) se ejecutan como test.

### Web y API (`apps/web`)
- Cada ruta: caso correcto, errores (400/401/403/404/413/422) y mensajes en castellano.
- **Aislamiento**: el equipo A no puede leer, renombrar, activar ni usar en el sparring un modelo del equipo B (siempre `404`).
- Fases: cada acción bloqueada fuera de su fase.
- Admin: todas sus rutas responden `401` sin sesión de admin, también con la sesión de un equipo.
- Lanzar subronda: resultados guardados y reproducibles con la semilla.
- Torneo completo por la API, de crear los equipos al podio, con 10, 7, 5, 3 y 2 equipos (incluidos un equipo sin modelo y otro sin forja).
- Los combates usan semillas al azar: los tests del torneo comprueban propiedades (pasan los que más puntos tienen, cada gladiador lucha una vez por subronda…), no resultados concretos. Para un empate concreto se apuntan los combates a mano en la base de datos.

- **Equilibrio del sparring** (`apps/web/src/servidor/equilibrio.test.ts`): con dos modelos de alumno y el de los profes (los genera `notebook/generar_referencia.py`), los bots van de más fácil a más difícil y tener un modelo es mejor que jugar al azar ([motor.md §5](motor.md#5-bots-león-y-personalidades)).

- **Componentes** (`apps/web/src/interfaz/*.test.tsx`): con Testing Library sobre happy-dom y un `fetch` de mentira que responde por ruta (`servidorFalso`, en `interfaz/pruebas.ts`). Comprueban qué se enseña en cada fase, qué se manda a la API y qué pasa cuando responde con un error.

### End-to-end
- **Equipo**: entrar con el código → ver el panel → enviar un modelo (vía API) → aparece en la biblioteca → activarlo → forjar → sparring con animación → medalla.
- **Admin**: crear equipos → avanzar fases → cerrar el mercado → lanzar las subrondas de las 3 rondas con bonus y desempates → podio.
- **Arena**: recibe por Realtime la subronda y anima todos los duelos.
- **Notebook**: `Coliseo_solucion.ipynb` se ejecuta con nbclient apuntando a la API local y su modelo aparece en la biblioteca del equipo de prueba.

Cómo están hechos los del navegador (`apps/web/e2e`, `pnpm test:e2e`):

- Playwright con Chromium contra la web compilada (`next build --webpack`, como en producción, + `next start` en el puerto 3210) y la Supabase local. Usan una contraseña de admin y un `SESSION_SECRET` de prueba, no los de `.env.local`.
- **Borran los datos locales** (cada test empieza reiniciando el taller) y se niegan a correr si la URL de Supabase no es local.
- Van de uno en uno, porque comparten la base de datos.
- `datos.spec.ts` comprueba que la web publica el CSV de combates sin pedir sesión.
- El recorrido del admin crea 7 equipos y llega a los premios pulsando solo el botón principal del panel: pasa por las tres rondas, las dos fases de puntos extra y los combates contra el león de la ronda 1. Los desempates se lanzan si salen (los combates son al azar); el caso de un empate concreto está en los tests de integración.
- El de la arena comprueba que el cambio llega por Realtime: tiene que verse antes de lo que tarda el sondeo de respaldo.

Lo que **todavía no cubren**:

- La medalla del sparring: el combate es al azar y el test no puede contar con ganarlo. Está cubierta en los tests de componentes y de integración.
- El notebook con nbclient está en `notebook/tests` (job «Notebook (Python)» de la CI), contra una API falsa: la API de verdad la cubren los tests de integración de la web.

## 3. Integración continua (GitHub Actions)

En cada push a `develop` y a `main`:

1. `lint` + `typecheck` (ESLint, `tsc`).
2. Tests unitarios de TS (Vitest) y de Python (pytest).
3. Integración con Supabase local (`supabase start` + `pnpm test:integracion`, en `apps/web/integracion/`). Llaman a los route handlers con un `Request` y comprueban el resultado en la base de datos.
4. E2E con Playwright contra `next build` + `next start` y una Supabase local (`pnpm test:e2e`). En la CI cada test se reintenta una vez si falla.
5. Notebook con nbclient (`notebook/tests/test_notebook.py`): la solución se ejecuta entera contra una API falsa en `127.0.0.1` y el modelo enviado cumple el contrato; el de los alumnos, sin rellenar, no da ningún error en rojo. Job «Notebook (Python)» de la CI.

### Ramas

- Todo el trabajo se hace en `develop`. Nunca se hace commit directo en `main`.
- `main` recibe **un merge por fase terminada** (`git merge --no-ff develop`), solo después de ejecutar lint, typecheck y todos los tests con resultado en verde. Así `main` está siempre en verde.

## 4. Convenciones

- TypeScript en modo `strict`. Sin `any` salvo justificado.
- Textos de interfaz y mensajes de error **en castellano**.
- Commits pequeños, en castellano, con un mensaje simple, claro y directo: una línea que diga qué cambia.
- Ninguna regla del juego fuera de `packages/motor/src/reglas.ts`.
- Ningún secreto en el repo (`.env*` en `.gitignore`; `test_oculto.csv` nunca se sube).
