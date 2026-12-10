# Coliseo Workshop

Hackathon de ~90 min (16/12/2026) para alumnos de 1.º de IA y Ciencia de Datos que **nunca han programado**. Limpian un dataset de combates de gladiadores en Google Colab, entrenan un modelo que decide la acción de su gladiador en cada turno, lo envían a nuestra web y combaten en un torneo proyectado en una arena.

## Fuente de verdad

Los documentos de `docs/` mandan. Léelos antes de cambiar nada y actualízalos en el mismo commit si una decisión cambia:

| Tema | Documento |
|---|---|
| Índice y registro de decisiones | `docs/README.md` |
| Reglas del juego | `docs/logica-del-juego.md` |
| Torneo | `docs/torneo.md` |
| Arquitectura, stack, estructura del repo y calendario | `docs/arquitectura.md` |
| **Contratos entre piezas** (CSV, entradas del modelo, JSON del modelo, API del notebook) | `docs/contratos.md` |
| Dataset | `docs/dataset.md` |
| Notebook | `docs/notebook.md` |
| Motor de combate | `docs/motor.md` |
| Web y backend | `docs/web.md` |
| Tests | `docs/calidad.md` |
| Despliegue | `docs/despliegue.md` |

**No cambies `docs/contratos.md` sin que lo acuerden Marc y Jordi**: une las dos mitades del proyecto.

## Reparto

- **Marc**: todo el repo: `packages/motor`, `apps/web`, `supabase/` y `packages/dataset` (motor, web, API, torneo, visuales y dataset: trampa, CSV público y test oculto).
- **Jordi**: el notebook de Colab (`notebook/`), con todo su Python.

Desde el 10/12 el dataset lo genera Marc. El notebook **lee el CSV ya generado** (`apps/web/public/datos/combates_coliseo.csv`, publicado en `/datos/combates_coliseo.csv`) y no lo regenera. Si el notebook necesita un cambio en los datos, se pide a Marc; no se toca `packages/dataset` desde el lado del notebook.

## Convenciones

- Monorepo **pnpm** 12; Node 22 (`nvm use`); TypeScript `strict`; Python 3.12 (versión de Colab).
- Desde la raíz: `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm dev` (web en el puerto 3100) y `pnpm supabase start` (Supabase local con Docker). Detalle en `docs/despliegue.md §4`.
- **TDD**: test que falla → código → refactor. Unitarios, integración y e2e (`docs/calidad.md`).
- Las reglas del juego solo existen en `packages/motor/src/reglas.ts`. Nunca se reimplementan en otro sitio.
- Textos de interfaz, mensajes de error, notebook y commits **en castellano**.
- El notebook se genera con `notebook/construir.py`; no edites el `.ipynb` a mano.
- Ningún secreto en el repo; `test_oculto.csv` nunca se sube.
- Todo el trabajo va en la rama `develop`. `main` solo recibe un merge por fase terminada, con lint, typecheck y todos los tests en verde. Nunca se hace commit directo en `main`.
- Mensajes de commit simples, claros y directos: una línea que diga qué cambia.
