import type { Azar } from "./azar";
import {
  AZAR_GOLPE,
  DANIO_BASE,
  FURIA,
  LEON,
  MULT_MAS_RAPIDO,
  MULT_ROMPER_GUARDIA,
  REDUCCION_POR_DEFENSA,
} from "./reglas";
import type { Accion, Stats } from "./tipos";

/** Un gladiador en un turno, con su acción ya decidida. */
export interface Combatiente {
  stats: Stats;
  accion: Accion;
  /** Eficacia de su acción por fatiga (1, 0,8 o 0,6). */
  fatiga: number;
  furia: boolean;
  esLeon: boolean;
}

export interface ResultadoChoque {
  /** Daño que recibe A. */
  danioA: number;
  /** Daño que recibe B. */
  danioB: number;
}

/** Daño base de una acción con unos stats (§3.1). El de Defender es el del contraataque. */
export function danioBase(accion: Accion, stats: Stats): number {
  const { stat, base, porPunto } = DANIO_BASE[accion];
  return base + porPunto * stats[stat];
}

/**
 * Daño de un golpe (§3.6), redondeado a entero:
 * base × matriz × fatiga × furia × león × (1 − 0,02 · Defensa del que recibe) × azar.
 * Consume un valor de azar.
 */
function golpe(
  quienPega: Combatiente,
  quienRecibe: Combatiente,
  multiplicadorMatriz: number,
  azar: Azar,
): number {
  const base = danioBase(quienPega.accion, quienPega.stats);
  const furia = quienPega.furia ? FURIA.multiplicador : 1;
  const leon = quienPega.esLeon ? LEON.multiplicadorDanio : 1;
  const defensa = Math.max(0, 1 - REDUCCION_POR_DEFENSA * quienRecibe.stats.defensa);
  const suerte = azar.entre(AZAR_GOLPE.min, AZAR_GOLPE.max);
  const danio = base * multiplicadorMatriz * quienPega.fatiga * furia * leon * defensa * suerte;
  return Math.max(0, Math.round(danio));
}

/**
 * Daño que A le hace a B según la matriz de choques (§3.2), o 0 si no le pega.
 * Solo consume azar si hay golpe.
 */
function danioQueHace(yo: Combatiente, rival: Combatiente, azar: Azar): number {
  if (yo.accion === rival.accion) {
    if (yo.accion === "defender") {
      return 0;
    }
    // Atacar–Atacar o Fuerte–Fuerte: pegan los dos; el más rápido, un 25 % más.
    const masRapido = yo.stats.velocidad > rival.stats.velocidad;
    return golpe(yo, rival, masRapido ? MULT_MAS_RAPIDO : 1, azar);
  }

  switch (yo.accion) {
    case "atacar":
      // Corta la carga del Fuerte. Contra Defender solo pasa lo que el bloqueo fatigado no para.
      if (rival.accion === "fuerte") {
        return golpe(yo, rival, 1, azar);
      }
      return rival.fatiga < 1 ? golpe(yo, rival, 1 - rival.fatiga, azar) : 0;
    case "fuerte":
      // Rompe la guardia de Defender. Contra Atacar le cortan la carga y no pega.
      return rival.accion === "defender" ? golpe(yo, rival, MULT_ROMPER_GUARDIA, azar) : 0;
    case "defender":
      // Bloquea el Atacar y contraataca. Contra Fuerte no hace nada.
      return rival.accion === "atacar" ? golpe(yo, rival, 1, azar) : 0;
  }
}

/**
 * Resuelve un turno: las dos acciones chocan a la vez.
 * Orden de consumo del azar: primero el golpe de A (si lo hay), después el de B.
 */
export function resolverChoque(a: Combatiente, b: Combatiente, azar: Azar): ResultadoChoque {
  const danioB = danioQueHace(a, b, azar);
  const danioA = danioQueHace(b, a, azar);
  return { danioA, danioB };
}
