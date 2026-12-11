# Arquitectura — Coliseo

> Visión técnica de todo el proyecto. Las reglas del juego están en [logica-del-juego.md](logica-del-juego.md) y [torneo.md](torneo.md); lo que conecta las piezas, en [contratos.md](contratos.md).

## 1. Qué construimos

Un taller de ~90 min (16/12/2026) en el que equipos de alumnos de 1.º:

1. Limpian y exploran un dataset de combates en un **notebook de Google Colab** muy guiado.
2. Entrenan un modelo (árbol, random forest o gradient boosting) que decide la acción de su gladiador en cada turno.
3. Lo **envían a nuestra web**, donde se guarda en la biblioteca de modelos del equipo.
4. En la web **forjan** su gladiador (arma, armadura, puntos) y lo prueban en el **sparring**.
5. Combaten en el **torneo**, proyectado en una arena a pantalla completa.

## 2. Componentes

```
┌─────────────────────────┐        CSV (URL pública)        ┌──────────────────────────────┐
│  Google Colab (alumnos) │ ◀────────────────────────────── │  Web Next.js (Hostinger)     │
│  notebook + código de   │                                 │                              │
│  ayuda dentro           │ ── POST /api/v1/modelos ──────▶ │  /equipo  panel, modelos,    │
└─────────────────────────┘    (código de equipo)           │           forja, sparring    │
                                                            │  /arena   proyector          │
┌─────────────────────────┐                                 │  /admin   panel de control   │
│  Portátiles de equipos  │ ◀──── páginas de equipo ──────▶ │  /api/*   route handlers     │
└─────────────────────────┘                                 │     │                        │
                                                            │     ▼  @coliseo/motor (TS)   │
┌─────────────────────────┐   Realtime (estado torneo)      │  simula combates y evalúa    │
│  Proyector (/arena)     │ ◀────────────────────────────── │  modelos                     │
└─────────────────────────┘                                 └───────────────┬──────────────┘
                                                                            │ clave secreta
                                                                            ▼
                                                            ┌──────────────────────────────┐
                                                            │  Supabase (Postgres +        │
                                                            │  Realtime + Storage privado)  │
                                                            └──────────────────────────────┘
```

| Componente | Tecnología | Responsable |
|---|---|---|
| Motor de combate y evaluador de modelos | TypeScript puro, sin dependencias (`packages/motor`) | Marc |
| Web (equipos, arena, admin) y API | Next.js (App Router) + TypeScript (`apps/web`) | Marc |
| Base de datos y tiempo real | Supabase: Postgres, Realtime, Storage | Marc |
| Generador del dataset | Node + TypeScript que importa el motor (`packages/dataset`) | Marc (lo escribió Jordi) |
| Notebook de Colab | Python (pandas, scikit-learn, matplotlib) (`notebook/`) | Jordi |
| Visuales de la arena | Por decidir (con ayuda de herramientas de IA) | Marc |

## 3. Flujo de punta a punta

1. **Admin** crea los equipos en `/admin` y reparte los códigos (p. ej. `LOBO-7342`).
2. El equipo entra en la web con su código y ve su **panel con pasos**. El paso 1 es un botón «Abrir el notebook en Colab» (enlace al Drive del taller).
3. En Colab, la primera celda (código de ayuda, plegada) se ejecuta y comprueba el código de equipo contra la API. El notebook descarga el CSV desde la web.
4. Explorar → limpiar → calcular la etiqueta → preparar entradas → entrenar → métricas.
5. `enviar_modelo(modelo, nombre)` convierte el modelo al formato JSON de [contratos.md](contratos.md) y lo envía a `POST /api/v1/modelos`. La API lo valida, lo evalúa con el **test oculto** y lo guarda en la **biblioteca del equipo**.
6. En la web, el equipo elige qué modelo de su biblioteca es su gladiador, lo forja y lo prueba en el **sparring**: el servidor simula el combate con el motor y la web lo anima. El ciclo entrenar → enviar → probar se repite las veces que quieran.
7. El admin **cierra el mercado**: se congela la forja y el modelo activo de cada equipo.
8. Torneo: por cada subronda, el admin pulsa «Lanzar». El servidor sortea, **simula todos los combates con el motor** y guarda resultados y registros. Supabase Realtime avisa a `/arena`, que descarga los registros y los **anima** a la vez.
9. Entre rondas, los clasificados reparten sus puntos extra. Al final, el podio.

**Principio clave:** los combates siempre los calcula el **servidor** con el motor. El navegador solo anima registros. Así los resultados están en la base de datos, son reproducibles con la semilla y no se pueden manipular desde el cliente.

## 4. Estructura del repo (monorepo pnpm)

```
coliseo-workshop/
├── apps/
│   └── web/                 Next.js: páginas, route handlers, UI         (Marc)
├── packages/
│   ├── motor/               reglas, simulación, evaluador, bots, torneo  (Marc)
│   └── dataset/             generador del CSV y validaciones             (Marc)
├── notebook/                fuente del notebook, código de ayuda, tests  (Jordi)
├── supabase/
│   └── migrations/          esquema SQL y políticas RLS                  (Marc)
├── docs/                    fuente de verdad del diseño
├── .github/workflows/       CI
└── CLAUDE.md                instrucciones para Claude Code
```

- Gestor de paquetes: **pnpm workspaces**. Node 22 LTS. Python 3.12 (la versión de Colab).
- `@coliseo/motor` es la **única implementación de las reglas**: la usan la web, la API y el generador del dataset.

## 5. Reparto y orden de trabajo

| Día | Marc | Jordi |
|---|---|---|
| 10/12 | Documentación (este conjunto de docs) | Revisión de los docs |
| 11/12 | Motor con TDD: reglas, simulación, evaluador. **Publicarlo a primera hora** para desbloquear el dataset | Código de ayuda del notebook (`preparar_entradas`, exportación) y tests de paridad con fixtures; esqueleto del notebook |
| 12/12 | Supabase (esquema, RLS), API, sesión, panel de equipo, biblioteca, forja | Generador del dataset (personalidades, león, suciedad, trampa) y validaciones |
| 13/12 | Sparring, admin, torneo, arena (animación) | Notebook completo y probado en Colab; subirlo al Drive |
| 14/12 | Integración: notebook → API desplegada; e2e; despliegue en Hostinger | Integración y ajuste de valores *(ajustable)* con la validación |
| 15/12 | Ensayo completo con un equipo de prueba y arreglos | Ensayo y arreglos |

**Cambio del 10/12:** Marc lleva todo el repo, también el dataset (trampa, CSV público y test oculto); Jordi hace el notebook de Colab con el CSV ya generado. La tabla de arriba es el reparto inicial.

**Dependencia crítica:** el generador del dataset necesita el motor. Mientras tanto, Jordi avanza en todo lo que solo depende de [contratos.md](contratos.md).

## 6. Registro de decisiones técnicas

| Decisión | Motivo |
|---|---|
| Next.js full-stack + TypeScript | Una sola app para frontend y API; el motor TS se comparte sin duplicarlo. |
| Supabase | Postgres gestionado con panel para ver datos el día del taller, Realtime para el proyector y Storage privado para el test oculto. |
| Hostinger (Node.js) | Hosting ya contratado que admite Next.js. No hace falta VPS. |
| Un único motor en TS | Las reglas existen en un solo sitio (web, API y generador del dataset). |
| Combates simulados en el servidor | Resultados autoritativos, reproducibles y guardados; el cliente solo anima. |
| Modelos exportados a JSON propio (no pickle) | Seguro (pickle ejecuta código) y evaluable en TS. |
| Solo algoritmos de árboles | Árbol, random forest y gradient boosting comparten formato y evaluador, y son los que mejor capturan los patrones de este dataset. |
| Código de ayuda dentro del notebook | Los alumnos no dependen de archivos externos salvo el CSV. |
| Notebook en un Drive del taller | Enlace de Colab que cada alumno abre con su cuenta; se ejecuta en la nube de Google. |
| Código de equipo, sin cuentas | Cero fricción para alumnos; contraseña de admin en variables de entorno. |
| TDD con unitarios, integración y e2e | Plazo corto y sin plan B: el plan A tiene que estar probado. |
| Repo público | Decisión de Marc. Riesgo asumido: los docs revelan reglas y trampa; a los alumnos solo se les da la web. |
