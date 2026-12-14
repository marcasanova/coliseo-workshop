# Torneo — Coliseo

> Resuelve la issue #19 «Torneo 1 vs 1 para N equipos». Las reglas de cada combate están en [logica-del-juego.md](logica-del-juego.md).

## 1. Estructura

El torneo tiene **3 rondas**. Cada ronda se divide en **subrondas**: en cada subronda se sortean los emparejamientos y **todos los combates se juegan a la vez**.

| Ronda | Quién combate | Subrondas | Emparejamientos |
|---|---|---|---|
| **1** | Todos los gladiadores | 5 | aleatorios en cada subronda |
| **2** | La mitad con más puntos (redondeando hacia arriba) | 3 | aleatorios en cada subronda |
| **3 (final)** | Los 3 con más puntos | 3 | triangular: todos contra todos |

Ejemplo con 10 equipos: ronda 1 con 10 (5 combates a la vez), ronda 2 con 5, final con 3.

- Los emparejamientos son aleatorios e independientes en cada subronda: se puede repetir rival.
- **Equipos pocos:** con 4–6 equipos se salta la ronda 2 (de la ronda 1 se pasa directamente a la final); con 3 se juega solo la final.
- **Juegan todos los equipos.** Al cerrar el mercado, al equipo que no ha enviado ningún modelo se le asigna un modelo por defecto (siempre ataca) y al que no ha forjado, un gladiador por defecto con el nombre del equipo. Detalle en [web.md §5](web.md#cambio-de-fase).

## 2. El león

- En las **rondas 1 y 2**, si el número de gladiadores es **impar**, el que se queda sin rival en una subronda **combate contra el león**.
- Ejemplo con 7 equipos: en cada subronda de la ronda 1 hay 3 combates entre gladiadores y 1 contra el león; la ronda 2 (4 gladiadores) no tiene león.
- **El león se reparte**: en cada subronda le toca a uno de los que todavía no lo han tenido en esa ronda, sorteado entre ellos. Nadie lo repite hasta que lo hayan tenido todos. Ejemplo con 10 equipos: la ronda 2 (5 gladiadores, 3 subrondas) tiene 3 combates contra el león, cada uno con un gladiador distinto. Antes del 14/12/2026 se sorteaba entre todos y a uno le podía tocar dos veces, y con él casi 6 puntos regalados.
- Combatir contra el león puntúa **igual que un combate normal**.
- **En la final no sale el león**: en cada subronda combaten 2 y el tercero espera.

Stats y comportamiento del león: [logica-del-juego.md §6](logica-del-juego.md#6-el-león).

## 3. Puntuación

| Resultado | Puntos |
|---|---|
| Victoria | 3 |
| Empate | 1 |
| Derrota | 0 |

- **Los puntos se reinician en cada ronda**: cada ronda empieza de 0 y la vida se restablece en cada combate.
- La ronda 1 y la 2 solo sirven para clasificarse; **el ranking 1.º–2.º–3.º sale de la final**.
- Del 4.º puesto en adelante: primero quien llegó más lejos y, dentro de la misma ronda, por puntos.

### Desempates

Si hay empate a puntos en el corte de una ronda (quién pasa) o en el ranking final, se juega un **combate de desempate con la mitad de vida** (100). Si empatan tres (p. ej. en la final, todos con 3 puntos), se juega un mini-triangular de desempate a media vida.

Si el desempate también acaba en empate se repite, **como mucho 3 veces**; después decide la vida con la que acabaron el último y, si no, un sorteo ([motor.md §6](motor.md#6-torneo)). Un empate que no decide nada (por ejemplo, entre dos que pasan igualmente) no se desempata.

## 4. Puntos extra entre rondas

- Al **pasar a la ronda 2**, cada gladiador recibe **+3 puntos libres**; al **llegar a la final**, **+3** más.
- Se asignan durante **1 minuto** entre rondas, tras haber visto los combates, a Fuerza, Velocidad o Defensa sin límite.
- **Arma y armadura no se pueden cambiar.** El modelo tampoco.
- Al equipo que no los reparte a tiempo se le reparten solos al empezar la ronda siguiente: +1 a cada stat.

## 5. Tiempos

- Casi todos los combates acaban por KO hacia el turno 30 (~40–45 s). Como los de una subronda son simultáneos, la subronda dura lo que el más largo: normalmente **unos 60 s**. El límite es de 100 turnos (desde el 14/12/2026; antes, 40), así que un combate muy igualado puede alargar una subronda 1 minuto más, pero casi nunca pasa: el 99 % acaban antes del turno 58.
- Tras cada subronda, **~20 s** para mostrar la clasificación.

| Bloque | Cálculo | Tiempo |
|---|---|---|
| Ronda 1 | 5 subrondas × (60 s + 20 s) | ~6,5 min |
| Puntos extra | 1 min | 1 min |
| Ronda 2 | 3 subrondas × (60 s + 20 s) | ~4 min |
| Puntos extra | 1 min | 1 min |
| Final | 3 subrondas × (60 s + 20 s) | ~4 min |
| **Total** | | **~17 min** |

Los desempates (media vida, ~30 s) pueden sumar 1–2 min. La duración **no depende del número de equipos**, porque los combates de cada subronda son simultáneos.

## 6. Visualización

- Una **única arena a pantalla completa** en el proyector, con **todos los gladiadores de la ronda** combatiendo por parejas a la vez (con 10 equipos, 5 duelos simultáneos).
- Cada duelo muestra nombres, colores, barras de vida y la acción de cada turno.
- Entre subrondas, la clasificación de la ronda; entre rondas, la pantalla de puntos extra.
- La final, con 1 combate por subronda, se ve más grande y con más detalle.
