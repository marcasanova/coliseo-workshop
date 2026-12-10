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
