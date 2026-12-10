/**
 * Gladiadores históricos del dataset (docs/dataset.md §3 y §4).
 *
 * Cada uno tiene una personalidad oculta que decide sus acciones. La personalidad no sale
 * en el CSV, pero deja pistas que sí se ven: el equipo que suele llevar y su forma de jugar.
 * Los patrones de cada personalidad están en el motor (`personalidad()`), no aquí.
 */
import {
  NOMBRES_ARMADURAS,
  NOMBRES_ARMAS,
  personalidad,
  PUNTOS_EXTRA_POR_RONDA,
  PUNTOS_LIBRES,
  type Arma,
  type Armadura,
  type Azar,
  type Gladiador,
  type Personalidad,
  type Puntos,
} from "@coliseo/motor";

export interface GladiadorHistorico {
  /** La personalidad oculta: no aparece en el CSV. */
  personalidad: Personalidad;
  gladiador: Gladiador;
}

export interface ConfigGeneracion {
  /** Probabilidad de cada personalidad. Suman 1. */
  personalidades: Record<Personalidad, number>;
  /** El equipo que suele llevar cada personalidad. `null` = no tiene preferido. */
  equipoPreferido: Record<Personalidad, { armas: readonly Arma[]; armaduras: readonly Armadura[] } | null>;
  /** Probabilidad de llevar el equipo preferido. Si no, el equipo se sortea entre todos. */
  probEquipoPreferido: number;
  /** Puntos extra «por haber pasado de ronda» y su probabilidad. Suman 1. */
  puntosExtra: readonly { extra: number; prob: number }[];
}

/** Valores de docs/dataset.md §3 y §4. (ajustables con la validación de §8) */
export const GENERACION: ConfigGeneracion = {
  personalidades: { agresivo: 0.3, bruto: 0.2, prudente: 0.2, calculador: 0.15, imprevisible: 0.15 },
  equipoPreferido: {
    agresivo: { armas: ["lanza"], armaduras: ["ligera"] },
    bruto: { armas: ["hacha"], armaduras: ["pesada"] },
    prudente: { armas: ["tridente"], armaduras: ["media", "pesada"] },
    calculador: { armas: ["espada"], armaduras: ["media"] },
    imprevisible: null,
  },
  probEquipoPreferido: 0.6,
  puntosExtra: [
    { extra: 0, prob: 0.7 },
    { extra: PUNTOS_EXTRA_POR_RONDA, prob: 0.2 }, // pasó la ronda 1
    { extra: 2 * PUNTOS_EXTRA_POR_RONDA, prob: 0.1 }, // llegó a la final
  ],
};

/** Nombres para la columna `gladiador`. Es ruido: no tiene relación con nada. */
const NOMBRES = [
  "Spartacus", "Crixus", "Flamma", "Priscus", "Verus", "Carpophorus", "Tetraites", "Spiculus",
  "Celadus", "Hermes", "Triumphus", "Maximus", "Aurelius", "Cassius", "Decimus", "Felix",
  "Gaius", "Lucius", "Marcus", "Quintus", "Tiberius", "Titus", "Varro", "Septimus",
] as const;

/**
 * Crea un gladiador histórico al azar.
 *
 * El azar se consume en este orden: personalidad, equipo, puntos y nombre.
 */
export function crearGladiadorHistorico(azar: Azar, id: string, config = GENERACION): GladiadorHistorico {
  const tipo = sortear(azar, Object.entries(config.personalidades) as [Personalidad, number][]);

  const preferido = config.equipoPreferido[tipo];
  const llevaPreferido = preferido !== null && azar.ocurre(config.probEquipoPreferido);
  const arma = azar.elegir(llevaPreferido ? preferido.armas : NOMBRES_ARMAS);
  const armadura = azar.elegir(llevaPreferido ? preferido.armaduras : NOMBRES_ARMADURAS);

  const extra = sortear(azar, config.puntosExtra.map(({ extra, prob }) => [extra, prob] as const));
  const puntos = repartirPuntos(azar, PUNTOS_LIBRES + extra);

  return {
    personalidad: tipo,
    gladiador: { id, nombre: azar.elegir(NOMBRES), arma, armadura, puntos, decisor: personalidad(tipo) },
  };
}

/** Reparte los puntos de uno en uno, cada uno a un stat al azar. */
function repartirPuntos(azar: Azar, total: number): Puntos {
  const puntos: Puntos = { fuerza: 0, velocidad: 0, defensa: 0 };
  const stats = ["fuerza", "velocidad", "defensa"] as const;
  for (let i = 0; i < total; i++) {
    puntos[azar.elegir(stats)]++;
  }
  return puntos;
}

/** Elige una opción según su probabilidad. Consume un solo valor del azar. */
function sortear<T>(azar: Azar, opciones: readonly (readonly [T, number])[]): T {
  let tirada = azar.siguiente();
  for (const [opcion, prob] of opciones) {
    tirada -= prob;
    if (tirada < 0) return opcion;
  }
  // Por si las probabilidades no suman exactamente 1 por redondeo.
  const ultima = opciones[opciones.length - 1];
  if (ultima === undefined) throw new Error("No hay opciones para sortear.");
  return ultima[0];
}
