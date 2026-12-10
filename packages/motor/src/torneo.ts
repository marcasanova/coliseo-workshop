/**
 * Funciones puras del torneo (docs/torneo.md): qué rondas se juegan, quién combate
 * contra quién, cómo se puntúa y quién pasa. Los combates los lanza la API.
 */
import type { Azar } from "./azar";
import { PUNTOS_EXTRA_POR_RONDA, PUNTOS_LIBRES, TORNEO } from "./reglas";
import type { ResultadoCombate } from "./tipos";

/** 1 y 2 son clasificatorias; 3 es la final. */
export type Ronda = 1 | 2 | 3;

export interface EtapaTorneo {
  ronda: Ronda;
  /** Gladiadores que la juegan. */
  participantes: number;
  subrondas: number;
  /** Puntos libres con los que se juega: 5, más 3 por cada ronda superada. */
  puntosLibres: number;
  /** Si en cada subronda sobra uno, que combate contra el león. */
  conLeon: boolean;
}

/** Un combate: `b` es `null` cuando `a` combate contra el león. */
export interface Duelo {
  a: string;
  b: string | null;
}

export interface ResultadoDuelo extends Duelo {
  resultado: ResultadoCombate;
}

export interface FilaClasificacion {
  id: string;
  puntos: number;
  victorias: number;
  empates: number;
  derrotas: number;
  combates: number;
}

function sinRepetidos(ids: readonly string[]): void {
  if (new Set(ids).size !== ids.length) {
    throw new Error("Hay equipos repetidos.");
  }
}

/** Ordena por puntos de más a menos; a igualdad, mantiene el orden que traían. */
function porPuntos(clasificacion: readonly FilaClasificacion[]): FilaClasificacion[] {
  return clasificacion
    .map((fila, posicion) => ({ fila, posicion }))
    .sort((x, y) => y.fila.puntos - x.fila.puntos || x.posicion - y.posicion)
    .map(({ fila }) => fila);
}

/** Cuántos pasan a la ronda 2: la mitad con más puntos, redondeando hacia arriba. */
export function plazasRonda2(participantes: number): number {
  return Math.ceil(participantes / 2);
}

/**
 * Las rondas que se juegan según el número de equipos:
 * 7 o más, las tres; de 4 a 6, se salta la ronda 2; con 3, solo la final;
 * con 2, la final es directa entre los dos.
 */
export function planDelTorneo(equipos: number): EtapaTorneo[] {
  if (!Number.isInteger(equipos) || equipos < 2) {
    throw new Error("Hacen falta al menos 2 equipos para jugar el torneo.");
  }

  const participantes: Array<[Ronda, number]> = [];
  if (equipos > TORNEO.finalistas) {
    participantes.push([1, equipos]);
    if (equipos > TORNEO.sinRonda2Hasta) {
      participantes.push([2, plazasRonda2(equipos)]);
    }
  }
  participantes.push([3, Math.min(equipos, TORNEO.finalistas)]);

  return participantes.map(([ronda, cuantos], superadas) => ({
    ronda,
    participantes: cuantos,
    subrondas: TORNEO.subrondas[ronda],
    puntosLibres: PUNTOS_LIBRES + PUNTOS_EXTRA_POR_RONDA * superadas,
    conLeon: ronda !== 3 && cuantos % 2 === 1,
  }));
}

/**
 * Sortea los combates de una subronda de las rondas 1 y 2.
 * Si sobra uno, combate contra el león; sin león, descansa.
 * Consume un valor de azar por equipo menos uno.
 */
export function emparejar(
  ids: readonly string[],
  azar: Azar,
  opciones: { leon: boolean },
): { duelos: Duelo[]; descansa: string | null } {
  sinRepetidos(ids);

  // Barajado de Fisher-Yates.
  const barajados = [...ids];
  for (let i = barajados.length - 1; i > 0; i--) {
    const j = Math.floor(azar.siguiente() * (i + 1));
    const temporal = barajados[i] as string;
    barajados[i] = barajados[j] as string;
    barajados[j] = temporal;
  }

  const duelos: Duelo[] = [];
  for (let i = 0; i + 1 < barajados.length; i += 2) {
    duelos.push({ a: barajados[i] as string, b: barajados[i + 1] as string });
  }

  const sobra = barajados.length % 2 === 1 ? (barajados.at(-1) ?? null) : null;
  if (sobra !== null && opciones.leon) {
    duelos.push({ a: sobra, b: null });
    return { duelos, descansa: null };
  }
  return { duelos, descansa: sobra };
}

/**
 * Las 3 subrondas de la final, con un combate cada una.
 * Con 3 finalistas, todos contra todos (el tercero espera).
 * Con 2, tres combates entre ellos alternando el lado.
 */
export function calendarioTriangular(ids: readonly string[]): Duelo[][] {
  sinRepetidos(ids);
  const [x, y, z] = ids;
  if (ids.length === 3 && x !== undefined && y !== undefined && z !== undefined) {
    return [[{ a: x, b: y }], [{ a: y, b: z }], [{ a: z, b: x }]];
  }
  if (ids.length === 2 && x !== undefined && y !== undefined) {
    return [[{ a: x, b: y }], [{ a: y, b: x }], [{ a: x, b: y }]];
  }
  throw new Error("La final se juega con 2 o 3 gladiadores.");
}

/** Todos los combates entre los equipos de la lista: la mini-liga de un desempate. */
export function todosContraTodos(ids: readonly string[]): Duelo[] {
  sinRepetidos(ids);
  const duelos: Duelo[] = [];
  ids.forEach((a, i) => {
    for (const b of ids.slice(i + 1)) {
      duelos.push({ a, b });
    }
  });
  return duelos;
}

/**
 * Clasificación de una ronda: 3 puntos por victoria, 1 por empate y 0 por derrota.
 * Los combates contra el león puntúan igual. Va ordenada por puntos; los empatados
 * quedan en el orden de `ids` (los empates que importan se resuelven con un desempate).
 */
export function clasificar(
  ids: readonly string[],
  resultados: readonly ResultadoDuelo[],
): FilaClasificacion[] {
  sinRepetidos(ids);
  const filas = new Map<string, FilaClasificacion>(
    ids.map((id) => [id, { id, puntos: 0, victorias: 0, empates: 0, derrotas: 0, combates: 0 }]),
  );

  const apuntar = (id: string | null, desenlace: "victoria" | "empate" | "derrota") => {
    if (id === null) {
      return; // el león no puntúa
    }
    const fila = filas.get(id);
    if (!fila) {
      throw new Error(`El equipo «${id}» no participa en esta ronda.`);
    }
    fila.combates++;
    fila.puntos += TORNEO.puntos[desenlace];
    if (desenlace === "victoria") fila.victorias++;
    else if (desenlace === "empate") fila.empates++;
    else fila.derrotas++;
  };

  for (const { a, b, resultado } of resultados) {
    apuntar(a, resultado === "a" ? "victoria" : resultado === "b" ? "derrota" : "empate");
    apuntar(b, resultado === "b" ? "victoria" : resultado === "a" ? "derrota" : "empate");
  }
  return porPuntos([...filas.values()]);
}

/**
 * Quién pasa con `plazas` disponibles. Si hay un empate a puntos justo en el corte,
 * los empatados no pasan todavía: se juegan entre ellos las plazas que quedan en
 * un desempate (`todosContraTodos` a media vida), y su clasificación se vuelve a
 * pasar por esta función hasta que no quede empate.
 */
export function cortes(
  clasificacion: readonly FilaClasificacion[],
  plazas: number,
): { pasan: string[]; desempate: { ids: string[]; plazas: number } | null } {
  const ordenada = porPuntos(clasificacion);
  if (plazas >= ordenada.length) {
    return { pasan: ordenada.map((fila) => fila.id), desempate: null };
  }
  if (plazas <= 0) {
    return { pasan: [], desempate: null };
  }

  const puntosDelCorte = ordenada[plazas - 1]?.puntos;
  const primeroFuera = ordenada[plazas]?.puntos;
  if (primeroFuera !== puntosDelCorte) {
    return { pasan: ordenada.slice(0, plazas).map((fila) => fila.id), desempate: null };
  }

  const pasan = ordenada.filter((fila) => fila.puntos > (puntosDelCorte ?? 0)).map((fila) => fila.id);
  const empatados = ordenada.filter((fila) => fila.puntos === puntosDelCorte).map((fila) => fila.id);
  return { pasan, desempate: { ids: empatados, plazas: plazas - pasan.length } };
}

/**
 * Grupos de equipos empatados a puntos, de más a menos puntos. En la final,
 * cada grupo juega un desempate para decidir su orden en el podio.
 */
export function gruposEmpatados(clasificacion: readonly FilaClasificacion[]): string[][] {
  const grupos = new Map<number, string[]>();
  for (const fila of porPuntos(clasificacion)) {
    grupos.set(fila.puntos, [...(grupos.get(fila.puntos) ?? []), fila.id]);
  }
  return [...grupos.values()].filter((grupo) => grupo.length > 1);
}

/**
 * Ranking completo del torneo. Recibe el orden de cada ronda jugada, de la final
 * hacia atrás: primero el podio (con los desempates ya resueltos) y después cada
 * ronda anterior ordenada por puntos. Quien llegó más lejos queda por delante.
 */
export function rankingFinal(ordenes: ReadonlyArray<readonly string[]>): string[] {
  const ranking: string[] = [];
  for (const orden of ordenes) {
    for (const id of orden) {
      if (!ranking.includes(id)) {
        ranking.push(id);
      }
    }
  }
  return ranking;
}
