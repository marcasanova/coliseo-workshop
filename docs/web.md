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
| `/equipo/forja` | Arma, armadura, 5 puntos libres, nombre del gladiador, 2 colores y grito de guerra; vista previa de los stats resultantes. Debajo de los puntos, qué hace cada stat y una pista: «La mejor combinación depende de cómo juega vuestro modelo: probad varias en el sparring» (sin decir cuál es la mejor) |
| `/equipo/sparring` | Combates contra el bot fácil, medio, difícil o el león, con el modelo activo (o cualquiera de la biblioteca). Animación, resultado, vida restante y cuántas jugadas acertó el modelo. Al acabar, la página baja sola hasta el resultado. **Medallas** por vencer a cada bot |
| `/equipo/torneo` | Estado del torneo, clasificación de su ronda y, si se ha clasificado, **reparto de los +3 puntos extra** durante la fase de bonus |

Sin sesión de equipo, las páginas de `/equipo` mandan a `/`.

### Proyector y admin (sesión de admin)

| Ruta | Contenido |
|---|---|
| `/admin/entrar` | Entrar con la contraseña de admin |
| `/admin` | Panel de control (§6) |
| `/arena` | Pantalla completa para el proyector: los duelos de la subronda a la vez, clasificación entre subrondas, pantalla de bonus y podio. Escucha Realtime |

Sin sesión de admin, las dos últimas mandan a `/admin/entrar`.

### Cómo está hecha la interfaz

- Cada página (`apps/web/src/app/`) es un componente de servidor fino: comprueba la sesión (`servidor/paginas.ts`) y pinta un componente de `apps/web/src/interfaz/`, que es el que habla con la API. Ninguna página lee la base de datos por su cuenta: todo pasa por las rutas del §3.
- **Las páginas se ponen al día solas.** Las de equipo y el panel de admin vuelven a pedir sus datos cada 5 segundos: cuando el admin cambia de fase, a los equipos se les abren o se les cierran los pasos sin recargar. La arena escucha Realtime y, por si el aviso se pierde, vuelve a pedir los datos cada 15 segundos.
- **Combates**: `Combate` (`interfaz/combate.tsx`) reproduce un registro del motor turno a turno (1,2 s por turno). Encima de la escena va un **marcador** de madera con el nombre, la barra y la cifra de vida, la acción con la probabilidad con la que el modelo la eligió, la fatiga y la furia; al acabar, «Gana», «KO», «Pierde» o «Empate». La escena solo tiene los dibujos, los golpes con su daño, el grito de guerra y el cartel de «¡TIEMPO!», para que nada tape a los luchadores. No hay contador de turnos: el narrador ya dice en qué turno va. En el sparring lleva los botones Pausa, Ir al final y Repetir; en la arena no, y sale en modo **compacto** (notas cortas en una línea y sin «Su modelo prefería…»). El resultado y las medallas solo salen cuando acaba la animación. Si se acaban los turnos, sale un cartel de «¡TIEMPO!» sobre la escena y el desenlace empieza por «⏱️ ¡Tiempo!», para que se note que se gana a los puntos y no por KO.
- **Código de equipo**: al entrar se guarda en el `sessionStorage` de esa pestaña, solo para enseñarlo en el paso 1 del panel y poder copiarlo en el notebook. Se borra al salir. El equipo no puede volver a pedirlo al servidor: solo el admin lo ve en su panel.
- **Página de torneo del equipo**: enseña los resultados y la clasificación en cuanto se lanza la subronda, sin esperar a que la arena termine de animarla.
- Las preguntas de confirmación son las del navegador (`window.confirm`).

### Diseño: un álbum de cómic de romanos

Toda la web sigue una sola estética: **cómic humorístico franco-belga en 2D** (tinta negra gruesa, colores planos y vivos, caricatura). Se usa el estilo, no los personajes de ningún cómic: los gladiadores y el león son dibujos propios.

| Pieza | Dónde | Qué es |
|---|---|---|
| Sistema visual | `apps/web/src/app/globals.css` | Colores, viñetas de papel, tablón de madera de la cabecera, cartelas rojas (subtítulos), bocadillos (avisos), botones que se hunden, tablas con cabecera de pergamino, la escena del combate y la arena |
| Letras | `app/fuentes.ts`, con los archivos de `@fontsource/luckiest-guy` (rótulos) y `@fontsource/comic-neue` (texto) | `next/font/local` les pone hash, precarga el rótulo y el texto en negrita y genera una letra de respaldo con las medidas ajustadas (la página no salta al llegar la buena). Del alfabeto latino extendido y de la Comic Neue normal solo se descargan si una página los usa. Se sirven desde la propia web: no se pide nada a otros servidores |
| Personajes | `interfaz/gladiador.tsx` + `app/gladiador.css` | `Gladiador` y `Leon`, dibujados en SVG a mano. El gladiador cambia con el arma (4), la armadura (3) y los dos colores del equipo (penacho y túnica). Poses: reposo, atacar, fuerte (carga el arma detrás de la cabeza y la deja caer por encima) y defender. Estados: KO, golpeado, furia y cansado. Las zarpas del león giran sobre el extremo de la pata |
| Quién es quién | `interfaz/personaje.tsx` | `Personaje` pinta un gladiador o el león a partir de un `Aspecto` (el de una forja, el de un bot de sparring o el del león) |
| Fondos | `apps/web/src/app/arte/` | `arena` (la arena por dentro: fondo de los combates, la vitrina de la forja y la entrada) y `ciudad` (la ciudad con el coliseo: fondo de todas las páginas), cada una en AVIF, WebP y JPG. `globals.css` las enlaza con `image-set()` y el navegador elige el formato que entiende. Ilustraciones generadas para este proyecto; cómo regenerar los formatos, en `docs/despliegue.md` |

Reglas que hay que respetar al tocarlo:

- **Los dibujos son un adorno** (`aria-hidden`). Todo lo que pasa en un combate se sigue contando con texto (vida, acción, probabilidad, fatiga, furia, KO), y los tests miran ese texto, no el dibujo.
- **La lógica no depende del aspecto.** `Combate` recibe un `aspecto` opcional para cada lado; el reproductor (`reproductor.ts`) no sabe nada de dibujos.
- **En la arena manda que se lea desde el fondo del aula.** Los duelos se reparten en filas y columnas según cuántos haya (atributo `data-duelos`: 1, 2 y 3 en una fila; 4 en 2×2; 5-6 en 3×2; 7-8 en 4×2). Cada escena sale del espacio que queda en la pantalla, entre 16:9 y 5:4, de modo que todo cabe sin bajar (comprobado en 1920×1080 y 1280×800). Nombres, vida y acción van más grandes que en el portátil. Si la última fila va incompleta (5 o 7 duelos), queda centrada. Con 4 duelos o más, el narrador de cada duelo se oculta a la vista (sigue para los lectores de pantalla) y lo cuentan el marcador y los golpes. El desenlace en texto tampoco sale en la arena: ya lo dicen el marcador y el cartel de «¡TIEMPO!».
- **Lo que manda en cada pantalla, destacado; el resto, tranquilo.** Un solo botón principal (rojo) por pantalla; volver atrás va en `boton-secundario`. En el panel del equipo, los pasos hechos llevan el número en verde (`paso-hecho`); en el de admin, el taller va en su propia caja (`taller`).
- Las tablas van dentro de una caja `.tabla`, que lleva el marco y se desliza de lado en el móvil (la tabla sigue siendo una tabla para los lectores de pantalla).
- Las medidas de dentro de la escena del combate (letras, carteles, personajes) van en proporción a la escena (unidades `cqw`/`cqh`): el mismo combate sirve en el móvil, en el sparring y en el proyector.
- El foco del teclado siempre se ve: anillo azul y, sobre la madera de la cabecera o el cielo de la arena, de tinta.
- Con «reducir movimiento» activado en el sistema, no hay animaciones.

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
| `GET /api/equipo` | `{ equipo: { id, nombre }, fase, permisos: { enviar_modelo, forja, sparring, bonus }, forja, modeloActivoId, medallas, mensaje }`. `forja` y `modeloActivoId` son `null` hasta que existen |
| `GET /api/equipo/modelos` | Biblioteca: `{ modelos: [{ id, numero, nombre, algoritmo, nombreAlgoritmo, aciertoNotebook, notaTestOculto, creadoEn, activo }], modeloActivoId, mensaje }`, del más reciente al más antiguo. No devuelve el JSON de los modelos. Se puede consultar en cualquier fase |
| `PATCH /api/equipo/modelos/:id` | `{ nombre }` (1–60 caracteres) → renombrar |
| `PUT /api/equipo/modelo-activo` | `{ modeloId }` → elegir el modelo activo |
| `PUT /api/equipo/forja` | `{ nombre, color1, color2, grito?, arma, armadura, puntos: { fuerza, velocidad, defensa } }` → guarda la forja y devuelve `{ forja }` con los `stats` que resultan |
| `POST /api/equipo/sparring` | `{ bot, modeloId? }` (`bot`: `facil`, `medio`, `dificil` o `leon`; sin `modeloId` lucha el modelo activo) → `201` con `{ id, bot, semilla, resultado, vidaFinal, turnos, aciertos, registro, gladiador, rival, modelo, medallas, medallaNueva, mensaje }`. El equipo es siempre el lado `a` del registro |
| `PUT /api/equipo/bonus` | `{ puntos: { fuerza, velocidad, defensa } }` → reparte los 3 puntos extra. Solo en `bonus_1` y `bonus_2` y solo si el equipo se ha clasificado. Se puede cambiar mientras dure la fase |
| `GET /api/equipo/torneo` | El torneo visto por el equipo: lo mismo que `GET /api/admin/torneo` (sin `siguiente`), más `equipoId` y `misPuntosExtra: { clasificado, puedeRepartir, puntos }`. Se puede consultar en cualquier fase |

Errores comunes a las rutas de equipo:

| Código | Cuándo |
|---|---|
| `400` | Falta un campo o no vale; el `mensaje` dice cuál |
| `401` | Sin sesión de equipo |
| `403` | La fase no permite la acción (§5). Renombrar, elegir el modelo activo y forjar van juntos: solo en `entrenamiento`. También al repartir puntos extra sin haberse clasificado |
| `404` | El modelo no existe **o es de otro equipo** (desde fuera no se distinguen) |
| `409` | Sparring sin haber enviado ningún modelo o sin haber forjado |

Cómo se han concretado algunos detalles:

- **Modelo activo**: el primer modelo que envía un equipo queda como activo; los siguientes no lo cambian. Así un equipo que nunca entra en la biblioteca también tiene con qué luchar.
- **Forja**: hay que repartir exactamente los 5 puntos. El nombre admite de 1 a 30 caracteres, el grito hasta 80 (opcional) y los colores van en formato `#rrggbb`. Arma, armadura y puntos los valida `validarEquipamiento` del motor.
- **Jugadas acertadas** (`aciertos`): turnos en los que el gladiador hizo justo la acción que gana a la del rival en ese turno. Cuenta la acción ejecutada, que es la que se ve en la animación.
- **Medallas**: una por cada bot al que el equipo ha vencido alguna vez. No se guardan: salen de la tabla `sparring`.
- **Semilla** del sparring: la genera el servidor y la devuelve; con ella, la forja y el modelo, `simularCombate` repite el mismo combate.
- **Bot difícil**: juega con `modeloDeReferencia()` (`apps/web/src/servidor/modelo-de-referencia.ts`), el modelo de los profes. Es un boosting de 100 árboles de profundidad 3 entrenado con los datos limpios, como en el notebook de solución. Lo genera `notebook/generar_referencia.py` en `modelo-de-referencia.json`, que no se edita a mano. Cómo quedan de difíciles los bots: [motor.md §5](motor.md#5-bots-león-y-personalidades).

### Para el admin (cookie de sesión de admin)

| Método y ruta | Qué hace |
|---|---|
| `POST /api/admin/sesion` | `{ contrasena }` → cookie de sesión de admin. `400` sin contraseña, `401` si no es, `429` tras demasiados fallos. Para salir vale `DELETE /api/sesion` |
| `GET /api/admin/equipos` | `{ equipos: [{ id, nombre, codigo, creadoEn, modelos, modeloActivo: { numero, nombre }, forja: { nombre, arma, armadura }, combatesDeSparring }] }`, en el orden en que se crearon |
| `POST /api/admin/equipos` | `{ nombre }` (1–40 caracteres) → `201` con `{ equipo: { id, nombre, codigo } }`. `409` si el nombre ya existe o si el mercado ya está cerrado |
| `DELETE /api/admin/equipos/:id` | Borra el equipo con sus modelos, su forja y su sparring. `404` si no existe; `409` con el torneo empezado |
| `POST /api/admin/equipos/:id/codigo` | Da un código nuevo al equipo (el anterior deja de valer). Para cuando un equipo pierde el suyo |
| `GET /api/admin/modelos` | Todos los modelos de todos los equipos con su nota en el test oculto, de mejor a peor (los que no tienen nota, al final). Sin el JSON |
| `POST /api/admin/modelos/notas` | Vuelve a descargar el test oculto y pone nota a todos los modelos: `{ modelos, filas, mensaje }`. `409` si no hay test oculto en el almacén |
| `PUT /api/admin/fase` | `{ fase }` → cambia de fase (§5). `409` si no es la siguiente ni la anterior, o si falta algo para pasar |
| `GET /api/admin/torneo` | Cómo va el torneo (abajo) |
| `POST /api/admin/torneo/subronda` | Cuerpo: `{ subronda }`, el número de la subronda que se lanza (el que da `siguiente`). Sortea, simula todos los combates y los guarda. `201` con `{ ronda, subronda, totalSubrondas, combates }`. `400` sin número. `409` fuera de una ronda, si la ronda ya ha jugado todas, si esa subronda ya se ha jugado (doble clic) o si todavía no toca |
| `POST /api/admin/torneo/desempate` | Cuerpo: `{ tanda }`, el número de la tanda que se lanza (el que da `siguiente`). Juegan los empatados que se juegan algo. `201` con `{ ronda, tanda, combates, resuelto }`. `400` sin número. `409` si la ronda está a medias, si no hay empate que resolver, si esa tanda ya se ha jugado (doble clic) o si todavía no toca |
| `GET /api/arena/subronda` | Lo mismo que `GET /api/admin/torneo` y, además, el `registro` turno a turno de los combates de la última subronda (o del último desempate), para animarlos |
| `POST /api/admin/reiniciar` | `{ soloTorneo: true }` → borra combates, clasificación y puntos extra y vuelve a `mercado_cerrado` (se quedan equipos, modelos, forjas, sparring y gladiadores). `409` si el mercado no se ha cerrado. Si no, `{ conservarEquipos: true \| false }` (obligatorio) → borra modelos, forjas, sparring y torneo y vuelve a `preparacion`. Con `false` borra también los equipos |

Todas devuelven `401` sin sesión de admin (la de un equipo no vale).

`GET /api/admin/torneo` devuelve:

| Campo | Contenido |
|---|---|
| `fase`, `nombreFase` | La fase y su nombre para enseñar |
| `plan` | Las rondas que se juegan con ese número de equipos (`planDelTorneo`). Vacío hasta que se cierra el mercado |
| `gladiadores` | Los gladiadores congelados: `equipoId`, `equipo`, `nombre`, colores, grito, arma, armadura, `puntos` (forja + puntos extra), `stats`, `modelo: { numero, nombre }`, `forjaPorDefecto`, `modeloPorDefecto` |
| `ronda` | La ronda que se juega (o la que se acaba de jugar, en las fases de puntos extra y en los premios): `participantes`, `subrondasJugadas`, `totalSubrondas`, `completa`, `plazas` (`null` en la final), `clasificacion`, `desempatesPendientes`, `tandasDeDesempate` y `ultimo` (los combates de la última subronda o tanda) |
| `puntosExtra` | Solo en `bonus_1` y `bonus_2`: `porRepartir`, `clasificados` y `repartidos` |
| `ranking` | Solo en `premios`: todos los equipos, del primero al último |
| `siguiente` | Lo que toca hacer: `{ accion: "subronda", subronda }`, `{ accion: "desempate", tanda }`, `{ accion: "fase", fase }` o `null` al final. El panel de admin solo tiene que ofrecer ese botón y mandar de vuelta el número o la fase que pone ahí |

## 4. Seguridad y aislamiento

- **Cada equipo solo accede a sus recursos.** Todas las rutas de equipo obtienen el `equipo_id` de la sesión, **nunca** del cuerpo o la URL, y filtran por él. Un modelo de otro equipo devuelve `404`.
- Sesión: cookie `coliseo_sesion`, `httpOnly`, `secure` (en producción) y `sameSite=lax`, firmada con `SESSION_SECRET`. Contiene `equipo_id` o el rol admin y caduca a las 12 horas. Si el equipo se borra, su sesión deja de valer.
- Códigos de equipo: se guardan como hash (HMAC con `SESSION_SECRET`), que es con lo que se entra, y cifrados (AES-256-GCM con una clave sacada de `SESSION_SECRET`), para que el admin los vea en `GET /api/admin/equipos`. Sin `SESSION_SECRET` no se pueden leer desde la base de datos. Si cambia `SESSION_SECRET`, dejan de valer y no se pueden descifrar: hay que dar un código nuevo a cada equipo. Se aceptan en minúsculas y con espacios alrededor.
- Límite de intentos por IP en `POST /api/sesion` y en la API del notebook: más de 30 códigos incorrectos en 5 minutos bloquean esa dirección hasta que esos fallos caducan (`429`). Solo cuentan los fallos, porque toda la clase comparte la IP de la universidad. El contador vive en la memoria del servidor: se reinicia con cada despliegue.
- Contraseña de admin: solo se guarda su hash (scrypt con sal), en la variable de entorno `ADMIN_PASSWORD_HASH`. Se genera con `pnpm --filter web hash-admin`. Sin la variable no entra nadie. Más de 10 contraseñas incorrectas en 5 minutos bloquean esa dirección IP (`429`).
- Las rutas de admin y la de la arena exigen la sesión de admin; con la sesión de un equipo responden `401`.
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

### Cambio de fase

`PUT /api/admin/fase` solo deja pasar a la fase **siguiente** o volver a la **anterior**; pedir la fase en la que ya se está no hace nada. Qué fase es la siguiente depende del número de equipos (`planDelTorneo`): con 7 o más se juegan todas; con 4–6 se salta `ronda_2` y `bonus_2`; con 2–3 se pasa de `mercado_cerrado` a `final`.

| Paso | Qué hace | Qué exige |
|---|---|---|
| `preparacion` ↔ `entrenamiento` | Abre o cierra el envío de modelos, la forja y el sparring | — |
| `entrenamiento` → `mercado_cerrado` | Congela una copia del gladiador de cada equipo (forja + modelo activo) | Al menos 2 equipos |
| `mercado_cerrado` → `entrenamiento` | Reabre el mercado y borra las copias congeladas | — |
| `mercado_cerrado` → primera ronda | Apunta que la juegan todos los gladiadores | Al menos 2 gladiadores |
| `ronda_N` → `bonus_N` | Apunta quién se clasifica para la ronda siguiente, en el orden en que han quedado | Todas las subrondas jugadas y ningún desempate pendiente |
| `bonus_N` → ronda siguiente | Reparte los puntos extra a quien no los ha repartido | — |
| `final` → `premios` | — | Todas las subrondas jugadas y ningún desempate pendiente |

Empezado el torneo no se puede volver atrás: se reinicia.

Cómo se han concretado algunos detalles (**pendientes de confirmar**):

- **Equipo sin modelo**: al cerrar el mercado se le asigna el modelo por defecto («Modelo de reserva», en `apps/web/src/servidor/por-defecto.ts`): un árbol de una sola hoja que siempre ataca. Es flojo a propósito, para que no gane a un equipo que sí ha entrenado el suyo. Así juegan todos los equipos.
- **Equipo sin forja**: se le asigna la forja por defecto (espada, armadura media, puntos 2/2/1, colores grises) y su gladiador lleva el nombre del equipo.
- La respuesta de cerrar el mercado dice qué equipos se han quedado con el modelo o la forja por defecto (`conModeloPorDefecto`, `conForjaPorDefecto`), y los gladiadores lo llevan marcado.
- **Modelo que se congela**: el activo; si el equipo no tiene ninguno marcado, el último que envió.
- **Puntos extra sin repartir**: al empezar la ronda siguiente se reparten solos, a partes iguales (+1 a cada stat), y quedan marcados como automáticos.
- **Desempates**: se lanzan a mano desde el panel. Cada tanda la juegan todos los grupos de empatados que se juegan algo. Como mucho hay 3 tandas por empate (`TORNEO.maxDesempates`); si sigue habiendo empate decide la vida con la que acabaron la última y, si no, un sorteo.
- **Doble clic**: cambiar de fase, lanzar una subronda y lanzar un desempate solo se ejecutan una vez. Por eso la petición dice siempre qué quiere (a qué fase va, qué subronda o qué tanda lanza) en vez de pedir «lo siguiente»: la segunda petición pide algo que ya está hecho y recibe `409` (o `200` sin cambios, en el cambio de fase), llegue a la vez que la primera o cuando esta ya ha acabado. Si llegan justo a la vez, lo impide la base de datos (`unique` en `torneo_combates` y la función `cambiar_fase`).

## 6. Panel de admin

- **Equipos**: crear, borrar, ver y copiar los códigos; estado de cada equipo (modelos enviados, modelo activo, forja completa).
- **Fases**: botón para avanzar o retroceder, con confirmación.
- **Modelos**: ver todos los modelos con su nota del test oculto. Es solo una comprobación nuestra: el único premio es para el ganador del torneo. El botón «Recalcular las notas» se pulsa después de subir o cambiar el test oculto.
- **Torneo**: lanzar subronda, ver resultados, lanzar desempates, pasar a la siguiente ronda.
- **Reiniciar** el torneo para volver a jugarlo, o el taller entero entre el ensayo y el día de verdad.

Cómo se ha concretado:

- **Un solo botón para avanzar.** El panel ofrece lo que dice `siguiente` en `GET /api/admin/torneo`: «Empezar el entrenamiento», «Cerrar el mercado», «Empezar la Ronda 1», «Lanzar la subronda 2», «Lanzar el desempate 1», «Abrir los puntos extra», «Dar los premios»… Pulsándolo una y otra vez se va de la preparación a los premios. Los cambios de fase piden confirmación; las subrondas y los desempates no. Al lado, mientras se puede, está «Volver a: (fase anterior)».
- **Códigos de los equipos.** La columna «Código» tiene el código de cada equipo, **oculto** (••••••••) por si se proyecta el panel sin querer: con el código de otro equipo se entra como él. «Ver» lo enseña y «Ocultar» lo vuelve a esconder; «Copiar» lo copia sin enseñarlo, para mandárselo. Sale del servidor, así que se ve desde cualquier navegador. Los equipos creados antes de guardar los códigos cifrados (14/12/2026) salen con una raya: hay que darles un código nuevo una vez (el anterior deja de valer).
- **Pantalla del proyector**: el enlace de la cabecera (y el de la caja «Taller») abre `/arena` en otra pestaña. Es lo que ve la clase: se pone al día sola con cada paso del panel.
- **Reiniciar**: «Reiniciar solo el torneo» borra los combates, la clasificación y los puntos extra y vuelve a «Mercado cerrado», con los mismos equipos, modelos, forjas y sparring. Los otros dos, «Reiniciar conservando los equipos» y «Reiniciar y borrar los equipos», dejan el taller como al principio (vuelven a la preparación). Los tres piden confirmación.

### Arena

Una pantalla distinta según la fase, sin nada que pulsar para avanzar: se entera sola de lo que hace el admin.

| Fase | Qué enseña |
|---|---|
| `preparacion`, `entrenamiento` | El título y el mensaje de la fase |
| `mercado_cerrado` | Los gladiadores, con su ficha, y el plan del torneo |
| Rondas | Antes de la primera subronda, quién lucha. Después, **todos los combates de la subronda a la vez**; la clasificación y los resultados solo salen cuando han acabado todos |
| `bonus_1`, `bonus_2` | Los clasificados y quién ha repartido ya sus puntos extra (✅ o ⏳), sin decir cómo |
| `premios` | El podio y la clasificación final |

Durante una subronda hay dos botones para los profes: «Saltar los combates» (va directa a la clasificación) y «Repetir los combates».

## 7. Modelo de datos (Supabase)

| Tabla | Columnas principales |
|---|---|
| `equipos` | `id`, `nombre`, `codigo_hash`, `codigo_cifrado` (vacío en los equipos anteriores al 14/12/2026), `modelo_activo_id`, `creado_en` |
| `modelos` | `id`, `equipo_id`, `numero` (secuencial por equipo), `nombre`, `algoritmo`, `json` (jsonb), `tamano_bytes`, `acierto_notebook`, `nota_test_oculto`, `creado_en` |
| `forjas` | `equipo_id` (pk), `nombre_gladiador`, `color_1`, `color_2`, `grito`, `arma`, `armadura`, `puntos_fuerza`, `puntos_velocidad`, `puntos_defensa`, `actualizado_en` |
| `sparring` | `id`, `equipo_id`, `modelo_id`, `bot`, `semilla`, `resultado` (del equipo: `victoria`, `derrota`, `empate`), `vida_final`, `turnos`, `aciertos`, `creado_en` |
| `torneo_estado` | fila única: `fase`, `ronda`, `subronda`, `actualizado_en` |
| `gladiadores_congelados` | `equipo_id` (pk), copia de la forja (`nombre`, colores, `grito`, `arma`, `armadura`, puntos) y del modelo (`modelo_id`, `modelo_numero`, `modelo_nombre`, `modelo_json`) de cada equipo al cerrar el mercado; `forja_por_defecto`, `modelo_por_defecto` |
| `torneo_participantes` | `ronda`, `equipo_id`, `orden`: quién juega cada ronda y en qué orden entró |
| `torneo_bonus` | `equipo_id`, `fase` (`bonus_1` o `bonus_2`), `fuerza`, `velocidad`, `defensa`, `automatico`: los puntos extra repartidos |
| `torneo_combates` | `id`, `ronda`, `es_desempate`, `subronda` (en los desempates, número de tanda), `orden`, `equipo_a`, `equipo_b` (null = león), `semilla`, `vida_inicial`, `resultado`, `vida_a`, `vida_b`, `turnos`, `registro` (jsonb), `creado_en` |

- El modelo activo está en `equipos` y no en `forjas`, para poder elegirlo antes de forjar. Su clave ajena incluye el equipo (`(id, modelo_activo_id)` → `modelos (equipo_id, id)`): la base de datos no deja activar un modelo de otro equipo. Lo mismo en `sparring`.
- Los puntos extra no tocan la copia congelada: van en `torneo_bonus`. Cada ronda se juega con los puntos de la forja más los extra ganados **antes** de esa ronda, así que un combate antiguo se puede repetir idéntico aunque el gladiador haya recibido más puntos después.
- Las reglas del juego no se repiten en el SQL: qué armas hay, cuántos puntos se reparten, quién se clasifica y qué modelo se asigna por defecto lo decide la API con el motor. La base de datos solo guarda.
- La clasificación de cada ronda se calcula a partir de `torneo_combates` con `@coliseo/motor` (`apps/web/src/servidor/ronda.ts`). No se guarda.
- `unique (ronda, es_desempate, subronda, orden)` en `torneo_combates`: una subronda no se puede guardar dos veces.
- Lo que tiene que pasar todo a la vez está en funciones SQL que solo puede llamar el servidor: `insertar_modelo`, `cerrar_mercado` (cambia de fase y congela), `cambiar_fase` (cambia de fase solo si sigue en la que se esperaba y apunta los participantes), `reiniciar_taller` y `reiniciar_torneo`.
- Esquema y políticas en `supabase/migrations/` (Supabase CLI).

## 8. Flujos clave

**Recepción de un modelo:** API → código válido y fase `entrenamiento` → tamaño ≤ 2 MB → `validarModelo` → nota del test oculto (descarga `test_oculto.csv` del Storage privado y lo guarda en caché en memoria) → insertar con el siguiente `numero` → `201`.

- El `numero` lo asigna la función SQL `insertar_modelo`, que bloquea la fila del equipo: dos envíos a la vez no repiten número.
- Si todavía no hay test oculto en el Storage (o no se puede leer), el modelo se guarda igual con `nota_test_oculto` vacía. «Recalcular las notas» se la pone después.
- El servidor guarda el test oculto en memoria desde la primera descarga: si se cambia el archivo del Storage, no se entera hasta que se pulsa «Recalcular las notas» (o se reinicia).
- El nombre se recorta a 60 caracteres; si viene vacío se genera `#3 · Random Forest · 10:42` (hora de Madrid).

**Subronda del torneo:** admin pulsa «Lanzar subronda N» → comprobar que la N es la que toca → leer los gladiadores congelados de la ronda → `emparejar` (en la final, `calendarioTriangular`) → `simularCombate` para cada pareja con semillas nuevas → guardar en `torneo_combates` → actualizar `torneo_estado` → Realtime avisa a `/arena` → la arena pide `GET /api/arena/subronda` y anima todos los duelos a la vez.

- Con la `semilla`, la `vida_inicial` y los gladiadores congelados (más sus puntos extra), cada combate guardado se repite idéntico.
- Los desempates van igual, con `todosContraTodos` entre los empatados y la mitad de vida.

**Torneo completo:** el panel de admin pide `GET /api/admin/torneo` y ofrece el botón que dice `siguiente`: lanzar esa subronda, lanzar esa tanda de desempate o pasar a esa fase. Repitiéndolo se llega de `mercado_cerrado` a `premios`. Hay un test de integración que lo hace así con 10, 7, 5, 3 y 2 equipos (`apps/web/integracion/torneo-completo.test.ts`).

## 9. Hecho cuando

- [ ] Cada página y ruta tiene tests (ver [calidad.md](calidad.md)), incluido que un equipo **no** puede ver ni usar recursos de otro.
- [ ] El recorrido de un equipo y el del admin funcionan de punta a punta en el entorno desplegado.
