/**
 * Todas las reglas y números del juego (docs/logica-del-juego.md).
 * Es el único sitio donde se definen: nada de esto se repite en otro archivo.
 * Los valores marcados como (ajustable) se afinan con la validación del dataset.
 */
import type { Accion, Arma, Armadura, Stats } from "./tipos";

// §2.1 Vida
/** Vida de todos los gladiadores. (ajustable) */
export const VIDA_INICIAL = 200;

// §1 Duración. 14/12/2026: de 40 a 100. Casi todos los combates acaban por KO; el límite
// solo evita que uno muy igualado no acabe nunca.
export const MAX_TURNOS = 100;

// §2.3 Armas: solo dan stats. Reequilibradas el 14/12/2026 para los combates entre modelos
// de alumno, que defienden mucho: con los valores de antes, hacha + pesada ganaba casi siempre.
export const ARMAS: Record<Arma, Stats> = {
  espada: { fuerza: 10, velocidad: 11, defensa: 0 },
  lanza: { fuerza: 7, velocidad: 14, defensa: 0 },
  hacha: { fuerza: 12, velocidad: 9, defensa: 0 },
  tridente: { fuerza: 11, velocidad: 7, defensa: 8 },
};

/**
 * Las reglas con las que se simularon los combates del dataset: el CSV de los alumnos y el
 * test oculto. Son las de antes del reequilibrio del 14/12/2026. Los escribas apuntaron
 * combates antiguos: así el CSV, la trampa y el test oculto no cambian con el reequilibrio.
 */
export const REGLAS_DEL_DATASET: {
  armas: Readonly<Record<Arma, Stats>>;
  maxTurnos: number;
  /** Cuánto más pega el león (LEON.multiplicadorDanio). */
  danioLeon: number;
} = {
  armas: {
    espada: { fuerza: 10, velocidad: 11, defensa: 0 },
    lanza: { fuerza: 7, velocidad: 12, defensa: 0 },
    hacha: { fuerza: 16, velocidad: 9, defensa: 0 },
    tridente: { fuerza: 8, velocidad: 8, defensa: 4 },
  },
  maxTurnos: 40,
  danioLeon: 1.3,
};

// §2.4 Armaduras
export const ARMADURAS: Record<Armadura, { defensa: number; velocidad: number }> = {
  ligera: { defensa: 3, velocidad: 4 },
  media: { defensa: 8, velocidad: 0 },
  pesada: { defensa: 14, velocidad: -4 },
};

// §2.5 Puntos libres
export const PUNTOS_LIBRES = 5;
/** Puntos extra al pasar a la ronda 2 y otra vez al llegar a la final. */
export const PUNTOS_EXTRA_POR_RONDA = 3;

// §3.1 Daño base de cada acción: `base + porPunto · stat`. (ajustable)
export const DANIO_BASE: Record<Accion, { stat: keyof Stats; base: number; porPunto: number }> = {
  atacar: { stat: "velocidad", base: 4, porPunto: 0.8 },
  fuerte: { stat: "fuerza", base: 4, porPunto: 1.2 },
  defender: { stat: "defensa", base: 2, porPunto: 0.6 },
};

// §3.2 Matriz de choques. Ciclo: Atacar > Fuerte > Defender > Atacar.
/** La acción que gana a cada acción del rival. También es la etiqueta del dataset (§5.3). */
export const CONTRA: Record<Accion, Accion> = {
  atacar: "defender",
  fuerte: "atacar",
  defender: "fuerte",
};
/** El Fuerte rompe la guardia de Defender. */
export const MULT_ROMPER_GUARDIA = 1.25;
/** En Atacar–Atacar o Fuerte–Fuerte, bonus para el de más Velocidad efectiva. */
export const MULT_MAS_RAPIDO = 1.25;

// §3.4 Fatiga: eficacia de la acción según las veces seguidas que se usa.
// Si la lista se acaba, la acción está prohibida; `seSostiene` mantiene el último valor.
export const FATIGA: Record<Accion, { eficacia: readonly number[]; seSostiene: boolean }> = {
  atacar: { eficacia: [1, 0.8, 0.6], seSostiene: true },
  fuerte: { eficacia: [1], seSostiene: false },
  defender: { eficacia: [1, 0.8], seSostiene: false },
};

// §3.5 Furia (ajustable)
export const FURIA = {
  /** Por debajo de esta fracción de la vida inicial. */
  umbral: 0.25,
  multiplicador: 1.2,
};

// §3.6 Cálculo de un golpe
/** Cada punto de Defensa del que recibe reduce el daño un 2 %. */
export const REDUCCION_POR_DEFENSA = 0.02;
/** Azar del golpe: ±15 %. */
export const AZAR_GOLPE = { min: 0.85, max: 1.15 };

// §6 El león (ajustable)
export const LEON = {
  /** 1,5× la vida de un gladiador. */
  multiplicadorVida: 1.5,
  stats: { fuerza: 12, velocidad: 10, defensa: 6 } satisfies Stats,
  /**
   * Pega el doble (era 1,3 hasta el 14/12/2026). Los modelos le aprenden el ciclo y con 1,3
   * le ganaban el 95 %: al que le tocaba el león en el torneo se llevaba 3 puntos casi seguros.
   * Con 2, le ganan el 80 % y los combates duran lo mismo.
   */
  multiplicadorDanio: 2,
  ciclo: ["atacar", "atacar", "fuerte"] satisfies readonly Accion[],
  ruido: 0.15,
};

// Bots de sparring: con qué luchan (docs/motor.md §5). (ajustable)
// Cada uno tiene los puntos de una ronda del torneo: el fácil acaba de forjar (5), el medio
// ha pasado la ronda 1 (8) y el difícil es un finalista (11).
export const SPARRING: Record<
  "facil" | "medio" | "dificil",
  { arma: Arma; armadura: Armadura; puntos: Stats }
> = {
  // 14/12/2026: con armadura ligera y los puntos en fuerza, que casi no usa (ataca siempre).
  // Con el límite de 100 turnos, un modelo que defiende mucho ya no le gana a los puntos.
  facil: { arma: "espada", armadura: "ligera", puntos: { fuerza: 5, velocidad: 0, defensa: 0 } },
  medio: { arma: "espada", armadura: "media", puntos: { fuerza: 3, velocidad: 3, defensa: 2 } },
  dificil: { arma: "espada", armadura: "pesada", puntos: { fuerza: 4, velocidad: 4, defensa: 3 } },
};

// Torneo (docs/torneo.md)
export const TORNEO = {
  /** Subrondas de cada ronda: 1, 2 y 3 (la final). */
  subrondas: { 1: 5, 2: 3, 3: 3 },
  puntos: { victoria: 3, empate: 1, derrota: 0 },
  /** Gladiadores que juegan la final. */
  finalistas: 3,
  /** Con este número de equipos o menos se salta la ronda 2. */
  sinRonda2Hasta: 6,
  /** Los desempates se juegan con esta fracción de la vida. */
  vidaEnDesempate: 0.5,
  /**
   * Tandas de desempate que se juegan como mucho por un mismo empate. Si después sigue
   * habiendo empate, decide la vida con la que acabaron la última tanda y, si no, un sorteo.
   */
  maxDesempates: 3,
};

// Personalidades de los gladiadores históricos y de los bots (docs/dataset.md §4). (ajustable)
export const PERSONALIDAD = {
  /** Probabilidad de que una decisión se sustituya por una acción al azar. */
  ruido: 0.25,
  /** Agresivo: usa el Fuerte cuando el rival tiene menos de este % de vida. */
  agresivoRemataCon: 30,
  /** Bruto: con menos de este % de vida, Fuerte siempre que puede. */
  brutoPocaVida: 30,
  /** Prudente: defiende con menos de este % de vida. */
  prudenteSeCubreCon: 50,
};
