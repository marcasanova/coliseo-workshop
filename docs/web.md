# Web y backend — Coliseo

> Responsable: **Marc**. Issues #14, #15, #17, #18, #20, #21, #22. Arquitectura general en [arquitectura.md](arquitectura.md).

## 1. Stack

- **Next.js** (App Router) + **TypeScript** en `apps/web`.
- **Supabase**: Postgres (datos), Realtime (aviso al proyector) y Storage privado (test oculto). Cliente de servidor con la **clave secreta**; el navegador solo usa la clave pública para Realtime.
- `@coliseo/motor` para validar modelos, simular combates y calcular el torneo.
- Visuales de la arena: **por decidir**. Se diseñarán con ayuda de herramientas de IA. Requisito fijo: una arena a pantalla completa con todos los duelos de la subronda a la vez.

## 2. Páginas

### Equipos (sesión de equipo)

| Ruta | Contenido |
|---|---|
| `/` | Entrar con el código de equipo |
| `/equipo` | **Panel con pasos** que se desbloquean según la fase: 1) Abrir el notebook en Colab (botón + código para copiar), 2) Modelos, 3) Forja, 4) Sparring, 5) Torneo |
| `/equipo/modelos` | **Biblioteca**: todos los modelos enviados (nº, nombre, algoritmo, hora, acierto en el notebook, nota del test oculto). Renombrar y **elegir el modelo activo** |
| `/equipo/forja` | Arma, armadura, 5 puntos libres, nombre del gladiador, 2 colores y grito de guerra; vista previa de los stats resultantes |
| `/equipo/sparring` | Combates contra el bot fácil, medio, difícil o el león, con el modelo activo (o cualquiera de la biblioteca). Animación, resultado, vida restante y cuántas jugadas acertó el modelo. **Medallas** por vencer a cada bot |
| `/equipo/torneo` | Estado del torneo, clasificación de su ronda y, si se ha clasificado, **reparto de los +3 puntos extra** durante la fase de bonus |

### Proyector y admin (sesión de admin)

| Ruta | Contenido |
|---|---|
| `/arena` | Pantalla completa para el proyector: los duelos de la subronda a la vez, clasificación entre subrondas, pantalla de bonus y podio. Escucha Realtime |
| `/admin` | Panel de control (§6) |

## 3. API (route handlers)

Todas las respuestas son JSON con un campo `mensaje` en castellano. La lógica está en `apps/web/src/servidor/` (funciones que reciben un `Request` y devuelven un `Response`, sin depender de Next); los `route.ts` solo las exportan. Así los tests de integración las llaman directamente.

### Para el notebook (código de equipo en la cabecera)

Definida en [contratos.md §4](contratos.md#4-api-para-el-notebook): `GET /api/v1/equipo` y `POST /api/v1/modelos`.

Dos respuestas que el contrato no recoge todavía (pendientes de acordar con Jordi):

- `429` en las dos rutas cuando desde una dirección IP han llegado demasiados códigos incorrectos (§4).
- `403` en `POST /api/v1/modelos` durante la fase `preparacion`, con un mensaje distinto al de «mercado cerrado»: «⛔ Todavía no se pueden enviar modelos: espera a que empiece el entrenamiento.»

### Para las páginas de equipo (cookie de sesión de equipo)

| Método y ruta | Qué hace |
|---|---|
| `POST /api/sesion` | `{ codigo }` → cookie de sesión y `{ equipo, mensaje }`. `400` sin código, `401` si no existe, `429` tras demasiados fallos |
| `DELETE /api/sesion` | Sale (borra la cookie) |
| `GET /api/equipo` | `{ equipo: { id, nombre }, fase, permisos: { enviar_modelo, forja, sparring, bonus }, mensaje }`. `401` sin sesión de equipo |
| `GET /api/equipo/modelos` | Biblioteca del equipo |
| `PATCH /api/equipo/modelos/:id` | Renombrar |
| `PUT /api/equipo/modelo-activo` | Elegir el modelo activo |
| `PUT /api/equipo/forja` | Guardar la forja (valida arma, armadura y puntos) |
| `POST /api/equipo/sparring` | `{ bot, modeloId }` → el servidor simula y devuelve el registro para animarlo; guarda el resultado y las medallas |
| `PUT /api/equipo/bonus` | Repartir los puntos extra (solo clasificados y en fase de bonus) |

### Para el admin (cookie de sesión de admin)

| Método y ruta | Qué hace |
|---|---|
| `POST /api/admin/sesion` | Entra con la contraseña de admin |
| `GET/POST /api/admin/equipos` | Listar y crear equipos (genera los códigos) |
| `DELETE /api/admin/equipos/:id` | Borrar un equipo |
| `PUT /api/admin/fase` | Cambiar de fase (§5) |
| `POST /api/admin/torneo/subronda` | Lanzar la siguiente subronda: sortear, simular todos los combates y guardar |
| `POST /api/admin/torneo/desempate` | Lanzar los desempates pendientes |
| `GET /api/arena/subronda` | Registros de la subronda actual para animar |
| `POST /api/admin/reiniciar` | Borrar modelos, forjas, sparring y torneo (opción de conservar equipos) |

## 4. Seguridad y aislamiento

- **Cada equipo solo accede a sus recursos.** Todas las rutas de equipo obtienen el `equipo_id` de la sesión, **nunca** del cuerpo o la URL, y filtran por él. Un modelo de otro equipo devuelve `404`.
- Sesión: cookie `coliseo_sesion`, `httpOnly`, `secure` (en producción) y `sameSite=lax`, firmada con `SESSION_SECRET`. Contiene `equipo_id` o el rol admin y caduca a las 12 horas. Si el equipo se borra, su sesión deja de valer.
- Códigos de equipo: se guardan como hash (HMAC con `SESSION_SECRET`), así que **solo se pueden ver al crear el equipo** y dejan de valer si cambia `SESSION_SECRET`. Se aceptan en minúsculas y con espacios alrededor.
- Límite de intentos por IP en `POST /api/sesion` y en la API del notebook: más de 30 códigos incorrectos en 5 minutos bloquean esa dirección hasta que esos fallos caducan (`429`). Solo cuentan los fallos, porque toda la clase comparte la IP de la universidad. El contador vive en la memoria del servidor: se reinicia con cada despliegue.
- Contraseña de admin: hash en la variable de entorno `ADMIN_PASSWORD_HASH`.
- Supabase: **RLS activado en todas las tablas** y sin políticas para `anon`, salvo `SELECT` en `torneo_estado` (lo que escucha el proyector). Toda la lectura y escritura pasa por la API con la clave secreta, que nunca llega al navegador. Cada migración da los permisos (`grant`) de forma explícita: a `service_role` en todas las tablas y a `anon` solo `select` en `torneo_estado`.
- Validación de todo lo que entra (modelos con `validarModelo`, forja, bonus) en el servidor.

## 5. Fases

Las controla el admin; cada una abre o cierra acciones:

| Fase | Envío de modelos | Forja / modelo activo | Sparring | Bonus |
|---|---|---|---|---|
| `preparacion` | — | — | — | — |
| `entrenamiento` | ✅ | ✅ | ✅ | — |
| `mercado_cerrado` | — | — (se congela una copia de cada gladiador) | — | — |
| `ronda_1`, `ronda_2`, `final` | — | — | — | — |
| `bonus_1`, `bonus_2` | — | — | — | ✅ (solo clasificados) |
| `premios` | — | — | — | — |

## 6. Panel de admin

- **Equipos**: crear, borrar, ver y exportar a PDF o imprimir los códigos; estado de cada equipo (modelos enviados, modelo activo, forja completa).
- **Fases**: botón para avanzar o retroceder, con confirmación.
- **Modelos**: ver todos los modelos con su nota del test oculto (para el premio a la mejor limpieza).
- **Torneo**: lanzar subronda, ver resultados, lanzar desempates, pasar a la siguiente ronda.
- **Reiniciar** entre el ensayo y el taller.

## 7. Modelo de datos (Supabase)

| Tabla | Columnas principales |
|---|---|
| `equipos` | `id`, `nombre`, `codigo_hash`, `creado_en` |
| `modelos` | `id`, `equipo_id`, `numero` (secuencial por equipo), `nombre`, `algoritmo`, `json` (jsonb), `tamano_bytes`, `acierto_notebook`, `nota_test_oculto`, `creado_en` |
| `forjas` | `equipo_id` (pk), `nombre_gladiador`, `color_1`, `color_2`, `grito`, `arma`, `armadura`, `puntos_fuerza`, `puntos_velocidad`, `puntos_defensa`, `puntos_bonus`, `modelo_activo_id`, `actualizado_en` |
| `sparring` | `id`, `equipo_id`, `modelo_id`, `bot`, `semilla`, `resultado`, `vida_final`, `aciertos`, `creado_en` |
| `torneo_estado` | fila única: `fase`, `ronda`, `subronda`, `actualizado_en` |
| `gladiadores_congelados` | copia de forja + modelo de cada equipo al cerrar el mercado (actualizada con el bonus) |
| `torneo_combates` | `id`, `ronda`, `subronda`, `equipo_a`, `equipo_b` (null = león), `es_desempate`, `semilla`, `resultado`, `vida_a`, `vida_b`, `turnos`, `registro` (jsonb), `creado_en` |

- La clasificación de cada ronda se calcula a partir de `torneo_combates` (vista SQL o con `@coliseo/motor`).
- Esquema y políticas en `supabase/migrations/` (Supabase CLI).

## 8. Flujos clave

**Recepción de un modelo:** API → código válido y fase `entrenamiento` → tamaño ≤ 2 MB → `validarModelo` → nota del test oculto (descarga `test_oculto.csv` del Storage privado y lo guarda en caché en memoria) → insertar con el siguiente `numero` → `201`.

- El `numero` lo asigna la función SQL `insertar_modelo`, que bloquea la fila del equipo: dos envíos a la vez no repiten número.
- Si todavía no hay test oculto en el Storage (o no se puede leer), el modelo se guarda igual con `nota_test_oculto` vacía.
- El nombre se recorta a 60 caracteres; si viene vacío se genera `#3 · Random Forest · 10:42` (hora de Madrid).

**Subronda del torneo:** admin pulsa «Lanzar» → leer los gladiadores congelados de la ronda → `emparejar` → `simularCombate` para cada pareja con semillas nuevas → guardar en `torneo_combates` → actualizar `torneo_estado` → Realtime avisa a `/arena` → la arena pide `GET /api/arena/subronda` y anima todos los duelos a la vez.

## 9. Hecho cuando

- [ ] Cada página y ruta tiene tests (ver [calidad.md](calidad.md)), incluido que un equipo **no** puede ver ni usar recursos de otro.
- [ ] El recorrido de un equipo y el del admin funcionan de punta a punta en el entorno desplegado.
