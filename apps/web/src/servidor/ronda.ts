/**
 * Cómo va una ronda del torneo a partir de sus combates. Son cuentas sin base de datos:
 * las reglas (puntos, cortes, desempates) las pone `@coliseo/motor`.
 */
import {
  clasificar,
  ordenDeRonda,
  planDelTorneo,
  PUNTOS_EXTRA_POR_RONDA,
  TORNEO,
  type CombateDeDesempate,
  type FilaClasificacion,
  type Puntos,
  type Ronda,
} from "@coliseo/motor";
import type { Combate, PuntosExtra } from "./torneo-datos";

/** Lo que hace falta saber de un combate para las cuentas de la ronda. */
export type CombateJugado = Pick<
  Combate,
  "esDesempate" | "subronda" | "a" | "b" | "resultado" | "vidaA" | "vidaB" | "semilla"
>;

export interface SituacionDeRonda {
  ronda: Ronda;
  /** Quién la juega, en su orden de entrada. */
  ids: string[];
  totalSubrondas: number;
  subrondasJugadas: number;
  /** Se han jugado todas las subrondas (puede quedar algún desempate). */
  completa: boolean;
  /** Cuántos pasan a la ronda siguiente; en la final importan todos los puestos. */
  plazas: number | "todas";
  /** Puntos de la ronda, ya en el orden de `orden`. Los desempates no suman puntos. */
  clasificacion: FilaClasificacion[];
  /** Del primero al último. Con la ronda a medias o desempates pendientes es provisional. */
  orden: string[];
  /** Grupos de empatados que tienen que jugar ahora un desempate. */
  pendientes: string[][];
  /** Tandas de desempate ya jugadas. */
  tandas: number;
}

/** Cuántos pasan de esa ronda en un torneo con ese número de gladiadores. */
export function plazasDe(ronda: Ronda, gladiadores: number): number | "todas" {
  const plan = planDelTorneo(gladiadores);
  const siguiente = plan[plan.findIndex((etapa) => etapa.ronda === ronda) + 1];
  return siguiente && ronda !== 3 ? siguiente.participantes : "todas";
}

export function situacionDe(
  ronda: Ronda,
  ids: readonly string[],
  combates: readonly CombateJugado[],
  gladiadores: number,
): SituacionDeRonda {
  const deSubronda = combates.filter((combate) => !combate.esDesempate);
  const deDesempate = combates.filter((combate) => combate.esDesempate);
  const resultados = deSubronda.map(({ a, b, resultado }) => ({ a, b, resultado }));

  const totalSubrondas = TORNEO.subrondas[ronda];
  const subrondasJugadas = Math.max(0, ...deSubronda.map((combate) => combate.subronda));
  const completa = subrondasJugadas >= totalSubrondas;
  const tandas = Math.max(0, ...deDesempate.map((combate) => combate.subronda));
  const plazas = plazasDe(ronda, gladiadores);

  const porPuntos = clasificar(ids, resultados);
  const situacion = { ronda, ids: [...ids], totalSubrondas, subrondasJugadas, completa, plazas, tandas };
  if (!completa) {
    // Hasta que no acaba la ronda no se sabe qué empates importan.
    return { ...situacion, clasificacion: porPuntos, orden: porPuntos.map((fila) => fila.id), pendientes: [] };
  }

  const porTanda: CombateDeDesempate[][] = Array.from({ length: tandas }, (_, i) =>
    deDesempate.filter((combate) => combate.subronda === i + 1),
  );
  const { orden, pendientes } = ordenDeRonda(ids, resultados, porTanda, { plazas });
  const clasificacion = [...porPuntos].sort((x, y) => orden.indexOf(x.id) - orden.indexOf(y.id));
  return { ...situacion, clasificacion, orden, pendientes };
}

/**
 * Los puntos con los que un gladiador juega una ronda: los de la forja más los puntos
 * extra ganados antes de esa ronda. Así un combate antiguo se puede repetir idéntico
 * aunque después el gladiador haya recibido más puntos.
 */
export function puntosEnRonda(
  base: Puntos,
  extras: readonly PuntosExtra[],
  equipoId: string,
  ronda: Ronda,
): Puntos {
  const puntos = { ...base };
  for (const extra of extras) {
    // Los puntos extra de la ronda 1 valen desde la siguiente; los de la ronda 2, en la final.
    const yaGanados = extra.fase === "bonus_1" ? ronda >= 2 : ronda >= 3;
    if (extra.equipoId === equipoId && yaGanados) {
      puntos.fuerza += extra.puntos.fuerza;
      puntos.velocidad += extra.puntos.velocidad;
      puntos.defensa += extra.puntos.defensa;
    }
  }
  return puntos;
}

/** Reparto de los puntos extra para el clasificado que no los reparte a tiempo: a partes iguales. */
export function puntosExtraAutomaticos(): Puntos {
  const porStat = Math.floor(PUNTOS_EXTRA_POR_RONDA / 3);
  const sobran = PUNTOS_EXTRA_POR_RONDA - porStat * 3;
  return {
    fuerza: porStat + (sobran > 0 ? 1 : 0),
    velocidad: porStat + (sobran > 1 ? 1 : 0),
    defensa: porStat,
  };
}
