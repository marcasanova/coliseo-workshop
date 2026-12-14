/**
 * Funciones puras del torneo (docs/torneo.md): qué rondas se juegan, quién combate
 * contra quién, cómo se puntúa y quién pasa. Los combates los lanza la API.
 */
import { crearAzar, type Azar } from "./azar";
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
 * El león le toca a uno de los que menos veces lo han tenido en la ronda (`yaConLeon`,
 * una entrada por cada combate contra él), así que nadie lo repite mientras quede alguien
 * que no lo ha tenido.
 * Consume un valor de azar por equipo menos uno.
 */
export function emparejar(
  ids: readonly string[],
  azar: Azar,
  opciones: { leon: boolean; yaConLeon?: readonly string[] },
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

  // Si sobra uno, el último de los barajados que menos veces ha tenido el león pasa al
  // final. Como el barajado es al azar, entre ellos le toca a cualquiera por igual.
  if (barajados.length % 2 === 1 && opciones.leon) {
    const veces = (id: string) => (opciones.yaConLeon ?? []).filter((otro) => otro === id).length;
    const menos = Math.min(...barajados.map(veces));
    let posicion = barajados.length - 1;
    while (veces(barajados[posicion] as string) > menos) posicion--;
    barajados.push(...barajados.splice(posicion, 1));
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

/** Un combate de desempate ya jugado, con lo necesario para romper un empate que no se resuelve. */
export interface CombateDeDesempate extends ResultadoDuelo {
  /** Vida con la que acaba cada uno. */
  vidaA: number;
  vidaB: number;
  semilla: number;
}

/**
 * Orden de una ronda con sus desempates.
 *
 * `plazas` son los que pasan a la ronda siguiente: solo necesita desempate un empate a
 * puntos que cae justo en ese corte. Con `"todas"` (la final) importan todos los puestos.
 *
 * `tandas` son las tandas de desempate ya jugadas, en orden. En cada tanda, cada grupo
 * de empatados juega todos contra todos (`todosContraTodos`) a media vida. Si un grupo
 * sigue empatado, vuelve a jugar en la tanda siguiente, hasta `TORNEO.maxDesempates`;
 * a partir de ahí decide la vida con la que acabaron la última tanda y, si no, un
 * sorteo fijado por la semilla de sus combates (el mismo resultado cada vez que se calcula).
 *
 * Devuelve el orden completo y los grupos que tienen que jugar ahora un desempate.
 * Mientras haya `pendientes`, el orden entre ellos es provisional.
 */
export function ordenDeRonda(
  ids: readonly string[],
  resultados: readonly ResultadoDuelo[],
  tandas: ReadonlyArray<readonly CombateDeDesempate[]>,
  opciones: { plazas: number | "todas" },
): { orden: string[]; pendientes: string[][] } {
  sinRepetidos(ids);
  const { plazas } = opciones;
  const pendientes: string[][] = [];

  /** Si el orden dentro de un grupo que ocupa los puestos desde `inicio` cambia algo. */
  const importa = (inicio: number, cuantos: number): boolean =>
    plazas === "todas" || (inicio < plazas && plazas < inicio + cuantos);

  /** Ordena un grupo que ha agotado las tandas: por vida en la última y, si no, por sorteo. */
  function sinMasTandas(grupo: readonly string[], ultima: readonly CombateDeDesempate[]): string[] {
    const vida = new Map<string, number>();
    for (const combate of ultima) {
      vida.set(combate.a, (vida.get(combate.a) ?? 0) + combate.vidaA);
      if (combate.b !== null) vida.set(combate.b, (vida.get(combate.b) ?? 0) + combate.vidaB);
    }
    const azar = crearAzar(ultima[0]?.semilla ?? 0);
    const sorteo = new Map<string, number>([...grupo].sort().map((id) => [id, azar.siguiente()]));
    return [...grupo].sort(
      (x, y) =>
        (vida.get(y) ?? 0) - (vida.get(x) ?? 0) || (sorteo.get(x) ?? 0) - (sorteo.get(y) ?? 0),
    );
  }

  /**
   * Ordena `grupo` con los combates que ha jugado entre sí. `nivel` es cuántas tandas de
   * desempate lleva jugadas (0 = los combates de la ronda) y `ultimaTanda`, la última de ellas.
   */
  function ordenar(
    grupo: readonly string[],
    combates: readonly ResultadoDuelo[],
    ultimaTanda: readonly CombateDeDesempate[],
    nivel: number,
    inicio: number,
  ): string[] {
    const orden: string[] = [];
    const clasificacion = clasificar(grupo, combates);

    for (let i = 0; i < clasificacion.length; ) {
      const puntos = clasificacion[i]?.puntos;
      const empatados = clasificacion.filter((fila) => fila.puntos === puntos).map((fila) => fila.id);
      const puesto = inicio + i;
      i += empatados.length;

      if (empatados.length === 1 || !importa(puesto, empatados.length)) {
        orden.push(...empatados);
        continue;
      }
      if (nivel >= TORNEO.maxDesempates) {
        orden.push(...sinMasTandas(empatados, ultimaTanda));
        continue;
      }

      const entreEllos = (tandas[nivel] ?? []).filter(
        (combate) => empatados.includes(combate.a) && combate.b !== null && empatados.includes(combate.b),
      );
      if (entreEllos.length > 0) {
        // Ya han jugado el desempate de este nivel: se ordenan con él.
        orden.push(...ordenar(empatados, entreEllos, entreEllos, nivel + 1, puesto));
        continue;
      }

      pendientes.push(empatados);
      orden.push(...empatados);
    }
    return orden;
  }

  return { orden: ordenar(ids, resultados, [], 0, 0), pendientes };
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
