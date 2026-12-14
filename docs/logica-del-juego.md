# Lógica del juego — Coliseo

> Resuelve la issue #1 «Determinar la lógica del juego». El formato del torneo está en [torneo.md](torneo.md).
> Los valores marcados con *(ajustable)* son iniciales: se afinarán simulando combates (#7, #16) para que duren lo previsto y ninguna combinación gane siempre.
> Los detalles que aquí no se concretan (redondeo, empates, orden del azar…) están en [motor.md §3](motor.md#decisiones-de-implementación).

## 1. Resumen

- Combates siempre **1 vs 1**, por **turnos simultáneos**: los dos gladiadores eligen acción a la vez sin ver la del otro y después se resuelve el choque.
- Cada equipo **forja** su gladiador eligiendo arma y armadura (que dan sus stats) y repartiendo 5 puntos libres.
- En cada turno, **el modelo entrenado por el equipo decide la acción** de su gladiador. Para acertar tiene que anticipar lo que hará el rival.
- Todos los gladiadores tienen **la misma vida**. Lo que los diferencia es el equipo y el modelo.
- Duración: **1,5 s por turno, máximo 100 turnos**. Casi todos acaban por KO, hacia el turno 30 (~45 s); el límite solo evita que uno muy igualado no acabe nunca.

## 2. El gladiador

### 2.1 Vida

**200** para todos *(ajustable)*. Solo la reducen los golpes; la Defensa reduce el daño recibido.

### 2.2 Stats

| Stat | Qué potencia |
|---|---|
| **Velocidad** | La acción **Atacar** y quién golpea primero en choques iguales |
| **Fuerza** | La acción **Ataque fuerte** |
| **Defensa** | La acción **Defender** y reduce **todo** el daño recibido |

Los stats salen de **arma + armadura + 5 puntos libres**.

### 2.3 Armas

| Arma | Fuerza | Velocidad | Defensa | Estilo |
|---|---|---|---|---|
| **Espada** | 10 | 11 | 0 | equilibrada |
| **Lanza** | 7 | 14 | 0 | rápida → favorece Atacar |
| **Hacha** | 12 | 9 | 0 | bruta → favorece el Ataque fuerte |
| **Tridente** | 11 | 7 | 8 | táctica → favorece Defender |

Las armas **solo dan stats**: no hay ciclo de ventajas entre armas ni bonus especiales.

Valores *(ajustables)*, **reequilibrados el 14/12/2026** para los combates entre modelos de alumno. Los modelos defienden en el 58–64 % de los turnos, así que casi todo el daño llega con el Ataque fuerte y la Fuerza pesaba demasiado: con Hacha 16 / 9 / 0, Lanza 7 / 12 / 0 y Tridente 8 / 8 / 4, Hacha + Pesada ganaba el 73–77 % de los combates y era la mejor forja con 4 de 5 modelos; el tridente se quedaba en el 24–35 %. Con los actuales, medido con 5 modelos como los de los alumnos y 100 turnos de límite, las cuatro forjas «naturales» quedan entre el 56 % y el 62 % (Lanza + Ligera, Espada + Media, Hacha + Pesada y Tridente + Pesada), y las que mezclan estilos entre el 33 % y el 50 %. Cuál es la mejor depende de cómo juega cada modelo, y el reparto de puntos cambia 15–20 puntos dentro de una misma forja. Ninguna gana a todas: si todos copian una, hay otra que le gana.

**El dataset no cambia** con este reequilibrio: los escribas apuntaron combates antiguos, con las armas de antes, el límite de 40 turnos y el león de antes (`REGLAS_DEL_DATASET` en `reglas.ts`). El CSV de los alumnos, la trampa y el test oculto siguen siendo los mismos; el juego (forja, sparring y torneo) usa las armas nuevas.

Antes, el 10/12, se cambiaron al validar el dataset. Con los anteriores (Espada 10/10, Lanza 7/14, Hacha 15/6) la Velocidad pesaba demasiado, porque Atacar se puede repetir y el Ataque fuerte no: con el equipo al azar la lanza ganaba el 65 % de los combates y la hacha el 33 %. Con los actuales, las cuatro armas quedan entre el 42 % y el 51 %.

### 2.4 Armaduras

| Armadura | Defensa | Velocidad |
|---|---|---|
| **Ligera** | 3 | +4 |
| **Media** | 8 | 0 |
| **Pesada** | 14 | −4 |

La Velocidad de la armadura se suma a la del arma (Velocidad efectiva) y cuenta para todo: el daño de Atacar y los choques iguales.

### 2.5 Puntos libres

- **5 puntos** para repartir como se quiera entre Fuerza, Velocidad y Defensa, **sin límite por stat**.
- **+3 puntos** extra al pasar a la ronda 2 y **+3** más al llegar a la final, que se asignan tras ver los combates (ver [torneo.md](torneo.md)). Arma y armadura **no se pueden cambiar**.

Ejemplos (Fuerza / Velocidad / Defensa, sin puntos libres):

| Combinación | Stats | Perfil |
|---|---|---|
| Lanza + Ligera | 7 / 18 / 3 | relámpago |
| Hacha + Pesada | 12 / 5 / 14 | tanque |
| Espada + Media | 10 / 11 / 8 | equilibrado |
| Tridente + Pesada | 11 / 3 / 22 | muro |

## 3. Las acciones

### 3.1 Daño de cada acción

| Acción | Daño base | Idea |
|---|---|---|
| **Atacar** | `A = 4 + 0,8 · Velocidad` | golpe rápido y fiable |
| **Ataque fuerte** | `F = 4 + 1,2 · Fuerza` | golpe lento y potente |
| **Defender** (contraataque) | `C = 2 + 0,6 · Defensa` | bloquear y castigar |

*(fórmulas ajustables)*

### 3.2 Matriz de choques

Ciclo: **Atacar > Fuerte > Defender > Atacar**. Fila = mi acción, columna = acción del rival.

| Yo \ Rival | Atacar | Fuerte | Defender |
|---|---|---|---|
| **Atacar** | ambos reciben el Atacar del otro | el rival recibe mi `A` *(le corto la carga)*; yo nada | yo recibo su `C` *(me bloquea y contraataca)*; él nada |
| **Fuerte** | yo recibo su `A` *(me cortan)*; él nada | ambos reciben el Fuerte del otro | el rival recibe mi `F` × 1,25 *(rompo su guardia)*; yo nada |
| **Defender** | el rival recibe mi `C`; yo nada | yo recibo su `F` × 1,25 | nadie recibe daño |

**Choque igual** (Atacar–Atacar o Fuerte–Fuerte): el de más Velocidad efectiva golpea primero y hace **+25 %**. Con la misma Velocidad, sin bonus.

### 3.3 Ventajas e inconvenientes

| Acción | Ventajas | Inconvenientes |
|---|---|---|
| **Atacar** | fiable; gana al Fuerte; escala con Velocidad; se puede encadenar | poco daño; pierde contra Defender; repetirlo cansa |
| **Fuerte** | mucho daño; escala con Fuerza; rompe la guardia de Defender | pierde contra Atacar; en espejo ambos reciben mucho; no se puede repetir |
| **Defender** | bloquea Atacar y contraataca; escala con Defensa; nunca recibe daño de un Atacar | recibe el Fuerte × 1,25; contra Defender no pasa nada; máx. 2 turnos seguidos |

### 3.4 Fatiga (antispam)

Repetir la misma acción en turnos seguidos pierde eficacia. Se reinicia al cambiar de acción.

| Acción | 1.ª vez | 2.ª seguida | 3.ª seguida o más |
|---|---|---|---|
| Atacar | 100 % | 80 % | 60 % |
| Fuerte | 100 % | **prohibido** | — |
| Defender | 100 % | 80 % | **prohibido** |

El % se aplica al daño que hace la acción. En Defender se aplica también a lo que bloquea: al 80 % deja pasar un 20 % del Atacar del rival.

### 3.5 Furia

Con menos del **25 % de vida**, el gladiador hace **+20 %** de daño *(ajustable)*. Da remontadas.

### 3.6 Cálculo de un golpe

```
daño = daño base de la acción (A, F o C, según la matriz)
     × multiplicador de la matriz (1 o 1,25)
     × 1,25 si gana en Velocidad un choque igual
     × fatiga (1 / 0,8 / 0,6)
     × 1,2 si está en furia
     × (1 − 0,02 · Defensa del que recibe)
     × azar entre 0,85 y 1,15  (±15 %)
```

## 4. Fin del combate

- **KO**: gana quien deja al rival a 0. Si los dos llegan a 0 en el mismo turno → **empate**.
- **Límite de 100 turnos** (eran 40 hasta el 14/12/2026): gana quien tenga **más vida**; con la misma vida → **empate**. Casi nunca se llega: sin límite, todos los combates medidos acaban por KO (mediana ~31 turnos, el 99 % antes del turno 58). Con 40, se cortaban el 7–13 % de los combates y el 43 % de los del león, y se decidían a los puntos. Cuando pasa, la web lo deja claro con un cartel de «¡TIEMPO!».
- Puntos por resultado y desempates: ver [torneo.md](torneo.md).

## 5. El modelo

Un único modelo por gladiador **predice y decide**: recibe la situación del turno y devuelve la acción. No hay sorteo: se ejecuta **la acción más probable**.

### 5.1 Entradas (lo que ve en cada turno)

- Fuerza, Velocidad y Defensa propias y del rival
- Arma y armadura propias y del rival
- % de vida propia y del rival
- Número de turno
- **Las 3 últimas acciones del rival** (valor `ninguna` en los primeros turnos)
- **Mis 2 últimas acciones** (para que aprenda la fatiga)
- ¿El rival es el león? (sí / no)

### 5.2 Salida

**Atacar**, **Fuerte** o **Defender**, con una probabilidad para cada una. El coliseo la muestra (p. ej. «Atacar 70 %»).

Si la más probable está **prohibida por fatiga**, hace la siguiente más probable.

### 5.3 Etiqueta para entrenar

La etiqueta de cada turno del dataset histórico es **la acción que habría ganado ese turno**, es decir, la que contrarresta lo que hizo realmente el rival:

| El rival hizo | Etiqueta |
|---|---|
| Atacar | Defender |
| Fuerte | Atacar |
| Defender | Fuerte |

Para acertar, el modelo tiene que anticipar al rival a partir de sus stats, su equipo, su vida y sus últimas acciones.

## 6. El león

Rival que aparece cuando sobra un gladiador en las rondas 1 y 2 (detalle en [torneo.md](torneo.md)).

| | León |
|---|---|
| Vida | 300 (1,5× la de un gladiador) |
| Stats | Fuerza 12 · Velocidad 10 · Defensa 6, sin arma ni armadura *(ajustable)* |
| Daño | ×2: pega el doble (+30 % hasta el 14/12/2026) |
| Comportamiento | Ciclo fijo **Atacar → Atacar → Fuerte** y vuelta a empezar, con un 15 % de ruido |

Es poderoso pero se le puede ganar: defender sus Atacar (contraataque) y atacar cuando prepara el Fuerte (le cortas la carga). Habrá combates contra leones en el dataset histórico para que el modelo pueda aprender su patrón.

**Pega el doble** (14/12/2026). Los modelos le aprenden el ciclo: con +30 % le ganaban el 95 % de los combates (jugando al azar, el 3 %), y al que le tocaba el león en el torneo se llevaba 3 puntos casi seguros. Con ×2 le ganan el 80 % (el 83 % con los puntos de la ronda 2; el modelo más flojo de los 12 probados, el 63 %) y los combates duran lo mismo, unos 36 turnos. Con más vida en vez de más daño, el combate se alargaba hasta los 70 turnos. El dataset sigue con el león de antes (`REGLAS_DEL_DATASET.danioLeon`), así que el CSV y el test oculto no cambian.
