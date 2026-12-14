# Documentación — Coliseo

## Diseño del juego

| Documento | Contenido | Issues |
|---|---|---|
| [logica-del-juego.md](logica-del-juego.md) | Gladiador, stats, armas, armaduras, acciones, daño, fatiga, furia, fin del combate, modelo y león | #1 |
| [torneo.md](torneo.md) | Rondas, subrondas, león, puntuación, desempates, puntos extra, tiempos y visualización | #19 |

## Técnica

| Documento | Para | Contenido | Issues |
|---|---|---|---|
| [arquitectura.md](arquitectura.md) | ambos | Componentes, flujo de punta a punta, stack, estructura del repo, reparto y calendario | #14 |
| [contratos.md](contratos.md) | ambos | CSV, entradas del modelo, formato JSON del modelo y API del notebook | #12, #15 |
| [dataset.md](dataset.md) | Marc | Generación, personalidades, suciedad, trampa y validación | #7, #8 |
| [notebook.md](notebook.md) | Jordi | Principios pedagógicos, código de ayuda, secciones y reparto | #9–#13 |
| [motor.md](motor.md) | Marc | Paquete `@coliseo/motor`: simulación, evaluador, bots y torneo | #16 |
| [web.md](web.md) | Marc | Páginas, API, seguridad, fases, admin y modelo de datos | #15, #17, #18, #20–#22 |
| [calidad.md](calidad.md) | ambos | TDD, tests unitarios, de integración y e2e, CI | todas |
| [despliegue.md](despliegue.md) | ambos | Hostinger, Supabase, variables, notebook en Drive y lista previa | #23 |

## Registro de decisiones

### Juego (10/12/2026)

Respuesta a las propuestas de los comentarios del 07/12 y 09/12 en las issues:

| Propuesta | Decisión |
|---|---|
| Furia: más daño por debajo del 25 % de vida | **Aceptada**: +20 % |
| Elegir la acción por sorteo según las probabilidades del modelo | **Descartada**: se ejecuta la acción más probable |
| Clasificatoria de 3 rondas + top 4 al mejor de 3 | **Sustituida** por el formato de [torneo.md](torneo.md): 5 + 3 subrondas y triangular final |
| Combate contra un bot («el león») si el número es impar | **Aceptada**, en las rondas 1 y 2; no en la final |
| Retocar la forja entre rondas | **Cambiada**: solo +3 puntos libres al pasar de ronda; arma, armadura y modelo no se cambian |
| Puntos extra de stats por la nota de limpieza | **No se usan**; los puntos extra vienen de pasar de ronda |
| Reparto de 30 puntos entre Fuerza, Velocidad y Vitalidad | **Sustituido**: stats según arma + armadura + 5 puntos libres; vida igual para todos; sin Vitalidad |
| Ciclo de ventajas entre armas y especialidades | **Quitados**: las armas solo dan stats |

### Técnica (10/12/2026)

| Tema | Decisión |
|---|---|
| Stack | Next.js full-stack (TypeScript) + Supabase + Hostinger (Node.js); sin VPS |
| Motor | Un único paquete TS (`@coliseo/motor`) usado por la web, la API y el generador del dataset |
| Combates | Los simula el servidor; el navegador solo los anima |
| Dataset | 1 fila = 1 turno visto por un gladiador; ~1.000 combates; personalidades + ruido; suciedad clásica con la trampa de la hacha |
| Etiqueta | La calculan los alumnos a partir de `accion_rival` |
| Algoritmos | Árbol de decisión, Random Forest y Gradient Boosting, con límites de tamaño |
| Notebook | Muy guiado, con todo el código de ayuda dentro; enlace de Colab a un Drive del taller |
| Mini-combate | Sin mini-combate en el notebook: se prueba en el sparring de la web |
| Biblioteca de modelos | Cada envío se guarda; el equipo elige su modelo activo |
| Acceso | Código por equipo + contraseña de admin; cada equipo solo ve sus recursos |
| Proyector | Supabase Realtime |
| Visuales de la arena | Pendiente (se diseñarán con herramientas de IA) |
| Tests | TDD con unitarios, integración y e2e; CI en GitHub Actions |
| Plan B | No hay: el plan A se asegura con tests y ensayo |

### Dataset (10/12/2026)

| Tema | Decisión |
|---|---|
| Suciedad | Solo 4 problemas con una historia sencilla y una sola forma de arreglarlos (duplicados, texto desigual, vacíos, imposibles). Fuera: la variante `hacha.`, el texto desigual en `accion_rival` y el `turno` 0 ([dataset.md §5](dataset.md#5-suciedad)) |
| Trampa de la hacha | El 13 % de los combates está duplicado (antes el 4 %): con las armas nuevas hacía falta más para que la hacha saliera primera en los datos sucios, con 5,7 puntos de ventaja ([dataset.md §5](dataset.md#la-trampa)) |
| Datos desbalanceados | No es suciedad: se explica en el notebook como «el listón a superar» (decir siempre la acción más común) |

### Armas (10/12/2026)

| Tema | Decisión |
|---|---|
| Stats de las armas | Espada 10/11, Lanza 7/12, Hacha 16/9 (Fuerza/Velocidad); el Tridente no cambia. Con los anteriores la lanza ganaba el 65 % de los combates y la hacha el 33 %, lo que rompía la trampa del dataset ([logica-del-juego.md §2.3](logica-del-juego.md#23-armas)). Hay que volver a generar el dataset |

### Premio y reparto (10/12/2026)

| Tema | Decisión |
|---|---|
| Premio | **Uno solo: el ganador del torneo.** No hay premio a la mejor limpieza |
| Test oculto | Se queda como validación: cada equipo ve la nota de sus modelos en la biblioteca y nosotros comprobamos que limpiar mejora el modelo ([web.md §6](web.md#6-panel-de-admin)) |
| Reparto | **Marc lleva todo el repo, también el dataset** (trampa, CSV público y test oculto). **Jordi hace el notebook de Colab** y usa el CSV ya generado: no lo regenera |

### Notebook (12/12/2026)

| Tema | Decisión |
|---|---|
| Orden de la limpieza | Texto → gráfica → duplicados → **vacíos → imposibles**. Al revés, `between()` borraba sin avisar las ~3.000 filas con la vida vacía ([notebook.md §4](notebook.md#4-secciones)) |
| Pregunta de la trampa | `comprobar("respuesta", RESPUESTA)`: la palabra «trampa» no sale en el notebook, ni en el código de ayuda |
| Mensajes | Las funciones del notebook escriben y no devuelven nada; los huecos sin rellenar, las celdas sin ejecutar y las columnas que faltan dan un mensaje corto, sin errores en rojo ([notebook.md §3](notebook.md#3-código-de-ayuda-dentro-del-notebook)) |
| Fixtures de paridad | Los genera el notebook con datos reales (`notebook/generar_paridad.py`); el script provisional del motor se borra. También hay paridad de las entradas (`entradasDeFila` = `preparar_entradas`) |
| `inicial` del boosting | Se calcula con funciones públicas de scikit-learn, sin `_raw_predict_init` |
| Notebook en Colab | **Propuesta, a falta de que la vea Marc**: abrirlo desde GitHub (el repo es público), sin Drive. La solución no se sube al repo ([despliegue.md §5](despliegue.md#5-notebook-en-colab)) |

### Reequilibrio tras la prueba (14/12/2026)

Decidido por Jordi tras probar el taller en producción, a falta de que lo vea Marc. El contrato no cambia y el dataset tampoco.

| Tema | Decisión |
|---|---|
| Armas | Lanza 7 / 14 / 0, Hacha 12 / 9 / 0 y Tridente 11 / 7 / 8 (la Espada no cambia). Con las de antes, Hacha + Pesada ganaba el 73–77 % de los combates entre modelos de alumno, porque los modelos defienden mucho y casi todo el daño llega con el Ataque fuerte. Ahora las cuatro forjas «naturales» quedan entre el 56 % y el 62 %, la mejor depende del modelo y ninguna gana a todas ([logica-del-juego.md §2.3](logica-del-juego.md#23-armas)) |
| Límite de turnos | De 40 a **100**. Con 40 se cortaban el 7–13 % de los combates y el 43 % de los del león; sin límite, todos acaban por KO (el 99 % antes del turno 58). Si se llega, la web lo marca con un cartel de «¡TIEMPO!» |
| Dataset | **No cambia**: se simula con las armas de antes, 40 turnos y el león de antes (`REGLAS_DEL_DATASET` en `reglas.ts`). El CSV de los alumnos, la trampa y el test oculto siguen igual |
| Bot fácil | Espada + Ligera con los 5 puntos en fuerza (antes, Espada + Media con 2 / 2 / 1). Con 100 turnos, un modelo que defiende mucho ya no le ganaba a los puntos con armadura ligera. Ahora le gana el 100 % de los modelos probados ([motor.md §5](motor.md#5-bots-león-y-personalidades)) |
| Notebook | Las dudas se preguntan a los profes, no a Gemini, y no se dice qué algoritmo acierta más, para que prueben los tres |
| Forja | Explica qué hace cada estadística y da una pista: la mejor combinación depende del modelo, hay que probarla en el sparring |
| León en el torneo | **Se reparte**: en una ronda nadie lo repite hasta que lo hayan tenido todos. Antes se sorteaba entre todos en cada subronda, y con 10 equipos a uno le podía tocar dos veces en la ronda 2 ([torneo.md §2](torneo.md#2-el-león)) |
| León | **Pega el doble** (antes, un 30 % más). Los modelos le ganaban el 95 % y quien lo tenía se llevaba 3 puntos casi seguros; ahora le ganan el 80 %, con combates igual de largos. El dataset sigue con el león de antes ([logica-del-juego.md §6](logica-del-juego.md#6-el-león)) |

### Sparring (14/12/2026)

Decidido por Jordi, a falta de que lo vea Marc. Las reglas del juego, el dataset y el contrato no cambian: solo los bots.

| Tema | Decisión |
|---|---|
| Bot medio | El **Prudente** con ruido, en vez del Calculador. El Calculador contrarresta la última acción del rival y, como los modelos son previsibles, les ganaba casi siempre: un modelo le ganaba el 12 % de las veces y elegir al azar, el 71 % ([motor.md §5](motor.md#5-bots-león-y-personalidades)) |
| Bot difícil | El **modelo de los profes**: un boosting de 100 árboles entrenado con los datos limpios, que sustituye al árbol provisional. Lo genera `notebook/generar_referencia.py` |
| Equipo de los bots | Los puntos de una ronda del torneo: el fácil 5, el medio 8 y el difícil 11 (finalista). El medio lleva espada y armadura media, y el difícil espada y armadura pesada. Con un modelo, se gana el 94 %, el 76 % y el 36 % de los combates; eligiendo al azar, el 72 %, el 32 % y el 15 % |
| Elegir la acción por sorteo | **Se mantiene descartado.** Con sorteo, un modelo apenas le gana a quien elige al azar (51–57 %): el modelo dejaría de notarse |
| Torneo | No cambia. Entre modelos con forjas distintas solo hay un 0,7 % de empates; el resultado depende del modelo y de la forja |
