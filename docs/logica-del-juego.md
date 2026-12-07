# Lógica del juego — Coliseo

> Resuelve la issue #1 «Determinar la lógica del juego».
> Los números marcados con *(ajustable)* son valores iniciales: se afinarán simulando combates para que cada combate dure lo previsto.

## 1. Resumen

- Combates siempre **1 vs 1**, por **turnos simultáneos**: los dos gladiadores eligen acción a la vez sin ver la del otro y luego se resuelve el choque.
- Cada equipo **forja** su gladiador: reparte puntos entre 3 stats y elige arma y armadura.
- En cada turno, **el modelo entrenado por el equipo elige la acción** de su gladiador. Para acertar tiene que anticipar lo que hará el rival.
- Duración objetivo: **30 s – 1 min por combate** → unos **25–40 turnos** mostrando cada turno ~1,2 s.

## 2. El gladiador

### 2.1 Stats

Cada equipo reparte **30 puntos** entre 3 stats, con un mínimo de **3** y un máximo de **20** por stat.

| Stat | Qué hace |
|---|---|
| **Fuerza** | Daño base de cada golpe: `D = 4 + 0,8 · Fuerza` *(ajustable)* |
| **Velocidad** | En choques iguales (Atacar vs Atacar, Fuerte vs Fuerte), el más rápido golpea primero y hace **+25 %** de daño |
| **Vitalidad** | Vida inicial: `Vida = 60 + 8 · Vitalidad` *(ajustable)* |

### 2.2 Armas

Hay 4 armas en ciclo. Quien gana el cruce de armas hace **+25 %** de daño:

**Lanza > Espada > Hacha > Tridente > Lanza** (los cruces no adyacentes, Lanza–Hacha y Espada–Tridente, son neutrales)

Cada arma potencia además una acción:

| Arma | Especialidad |
|---|---|
| **Espada** | Atacar hace **+20 %** de daño (rápida, versátil) |
| **Lanza** | Al cortar un Ataque fuerte con Atacar, hace **1,5 × D** en vez de 1 × D (alcance) |
| **Hacha** | Ataque fuerte hace **+25 %** de daño (rompe guardias) |
| **Tridente** | El contraataque de Defender hace el **doble** (atrapa y castiga) |

### 2.3 Armaduras

Protección a cambio de velocidad:

| Armadura | Daño recibido | Velocidad |
|---|---|---|
| **Ligera** | sin reducción | **+3** |
| **Media** | **−15 %** | 0 |
| **Pesada** | **−30 %** | **−3** |

La velocidad de la armadura se suma a la stat Velocidad al comparar quién es más rápido.

## 3. El combate

### 3.1 Acciones

| Acción | Idea |
|---|---|
| **Atacar** | Golpe rápido y fiable |
| **Ataque fuerte** | Golpe lento y potente |
| **Defender** | Bloquear y contraatacar |

Ciclo: **Atacar > Fuerte > Defender > Atacar**.

### 3.2 Matriz de choques

`D` = daño base del que golpea (según su Fuerza). Fila = mi acción, columna = acción del rival.

| Yo \ Rival | Atacar | Fuerte | Defender |
|---|---|---|---|
| **Atacar** | ambos reciben 1 × D | el rival recibe 1 × D *(le corto la carga)* | yo recibo 0,5 × D *(me bloquea y contraataca)* |
| **Fuerte** | yo recibo 1 × D *(me cortan)* | ambos reciben 1,8 × D | el rival recibe 1,5 × D *(rompo su guardia)* |
| **Defender** | el rival recibe 0,5 × D *(contraataco)* | yo recibo 1,5 × D *(me rompen la guardia)* | nadie recibe daño |

### 3.3 Cálculo del daño de un golpe

```
daño = D del atacante
     × multiplicador de la matriz
     × bonus de arma (cruce +25 % y/o especialidad)
     × +25 % si gana en velocidad en un choque igual
     × (1 − reducción de la armadura del que recibe)
     × azar entre 0,85 y 1,15  (±15 %)
```

### 3.4 Fin del combate

- Gana quien deja la vida del rival a **0**. Si los dos llegan a 0 en el mismo turno, gana quien conserve más vida antes del golpe final y, si persiste el empate, el más rápido.
- Límite de **40 turnos** *(ajustable)*: si se alcanza, gana quien tenga más **% de vida** restante.

## 4. El modelo

Un único modelo por equipo **predice y decide**: recibe la situación del turno y devuelve directamente la acción del gladiador.

### 4.1 Entradas (lo que ve en cada turno)

- Stats, arma y armadura propias y del rival
- Vida actual propia y del rival (en %)
- Número de turno
- **Las 3 últimas acciones del rival** en este combate

### 4.2 Salida

La acción a realizar: **Atacar**, **Fuerte** o **Defender** (clasificación en 3 clases).

### 4.3 Etiqueta para entrenar

En el dataset histórico, la etiqueta de cada turno es **la acción que habría ganado ese turno**, es decir, la que contrarresta lo que hizo realmente el rival:

| El rival hizo | Etiqueta (acción ganadora) |
|---|---|
| Atacar | Defender |
| Fuerte | Atacar |
| Defender | Fuerte |

Para acertar esta etiqueta, el modelo tiene que aprender a anticipar al rival a partir de su equipo, su vida y sus últimas acciones.

### 4.4 En el coliseo

Se muestra la probabilidad que el modelo da a cada acción (p. ej. «Atacar 70 %»), para que se vea que el gladiador «piensa».

## 5. Torneo

- Combates **secuenciales** (uno detrás de otro en el proyector).
- Emparejamientos **por sorteo**, **eliminación directa**, sin repesca.
- Funciona con cualquier número de equipos: si no es potencia de 2, el sorteo da **pase directo** a los equipos necesarios en la primera ronda.
- El ganador de la final gana el hackathon.

Con 10 equipos: 9 combates × ~1 min ≈ **10 minutos** de torneo.

## 6. Pendiente (otras issues)

- Cómo se comportan los gladiadores del dataset histórico y cuál es la trampa de los datos sucios → #7 y #8.
- Comprobar por simulación que ninguna combinación de stats, arma y armadura gana siempre y que los combates duran 25–40 turnos → #7 y #16.
- Si existen bonificaciones por buena limpieza o calidad del modelo → #22.
