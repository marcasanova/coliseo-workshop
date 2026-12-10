/** Acciones de un turno, en el orden de las clases del modelo (docs/contratos.md §2). */
export const ACCIONES = ["atacar", "fuerte", "defender"] as const;

export type Accion = (typeof ACCIONES)[number];
