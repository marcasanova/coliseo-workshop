import { planDelTorneo, type Ronda } from "@coliseo/motor";

/** Fases del taller, en orden. Las cambia el admin (docs/web.md §5). */
export const FASES = [
  "preparacion",
  "entrenamiento",
  "mercado_cerrado",
  "ronda_1",
  "bonus_1",
  "ronda_2",
  "bonus_2",
  "final",
  "premios",
] as const;
export type Fase = (typeof FASES)[number];

/** Lo que puede hacer un equipo, según la fase. */
export type Accion = "enviar_modelo" | "forja" | "sparring" | "bonus";

const PERMITIDO: Record<Fase, readonly Accion[]> = {
  preparacion: [],
  entrenamiento: ["enviar_modelo", "forja", "sparring"],
  mercado_cerrado: [],
  ronda_1: [],
  bonus_1: ["bonus"],
  ronda_2: [],
  bonus_2: ["bonus"],
  final: [],
  premios: [],
};

export function esFase(valor: unknown): valor is Fase {
  return FASES.some((fase) => fase === valor);
}

/** Si en esa fase un equipo puede hacer esa acción. */
export function permite(fase: Fase, accion: Accion): boolean {
  return PERMITIDO[fase].includes(accion);
}

/** Nombre de cada fase para enseñarlo. */
export const NOMBRE_FASE: Record<Fase, string> = {
  preparacion: "Preparación",
  entrenamiento: "Entrenamiento",
  mercado_cerrado: "Mercado cerrado",
  ronda_1: "Ronda 1",
  bonus_1: "Puntos extra (1)",
  ronda_2: "Ronda 2",
  bonus_2: "Puntos extra (2)",
  final: "Final",
  premios: "Premios",
};

const FASE_DE_RONDA: Record<Ronda, Fase> = { 1: "ronda_1", 2: "ronda_2", 3: "final" };

/** La fase en la que se juegan los combates de esa ronda. */
export function faseDeRonda(ronda: Ronda): Fase {
  return FASE_DE_RONDA[ronda];
}

/** La ronda del torneo que se juega en esa fase; `null` si en esa fase no hay combates. */
export function rondaDeFase(fase: Fase): Ronda | null {
  return fase === "ronda_1" ? 1 : fase === "ronda_2" ? 2 : fase === "final" ? 3 : null;
}

/**
 * Fases del torneo, en orden, para ese número de equipos: después de cada ronda que no
 * es la final vienen sus puntos extra, y al acabar la final, los premios.
 * Con menos de 2 equipos no hay torneo.
 */
function fasesDelTorneo(equipos: number): Fase[] {
  if (equipos < 2) {
    return [];
  }
  const fases: Fase[] = [];
  for (const { ronda } of planDelTorneo(equipos)) {
    fases.push(faseDeRonda(ronda));
    if (ronda !== 3) {
      fases.push(ronda === 1 ? "bonus_1" : "bonus_2");
    }
  }
  return [...fases, "premios"];
}

/** La fase que viene después. `null` si no hay siguiente (o no hay equipos para jugar). */
export function siguienteFase(fase: Fase, equipos: number): Fase | null {
  const orden: Fase[] = ["preparacion", "entrenamiento", "mercado_cerrado", ...fasesDelTorneo(equipos)];
  const posicion = orden.indexOf(fase);
  return posicion < 0 ? null : (orden[posicion + 1] ?? null);
}

/** La fase a la que se puede volver. Empezado el torneo no hay vuelta atrás: se reinicia. */
export function faseAnterior(fase: Fase): Fase | null {
  return fase === "entrenamiento" ? "preparacion" : fase === "mercado_cerrado" ? "entrenamiento" : null;
}
