// Columnas y valores del CSV, según docs/contratos.md §1.

import type { Accion, Arma, Armadura } from "@coliseo/motor";

/** Resultado final del combate para el gladiador de la fila. */
export type Resultado = "victoria" | "derrota" | "empate";

/** Una fila limpia: un turno visto por un gladiador. */
export interface FilaLimpia {
  id_combate: number;
  turno: number;
  arena: string;
  fecha: string;
  gladiador: string;
  mi_arma: Arma;
  mi_armadura: Armadura;
  mi_fuerza: number;
  mi_velocidad: number;
  mi_defensa: number;
  mi_vida_pct: number;
  rival_arma: Arma | "ninguna";
  rival_armadura: Armadura | "ninguna";
  rival_fuerza: number;
  rival_velocidad: number;
  rival_defensa: number;
  rival_vida_pct: number;
  rival_es_leon: 0 | 1;
  rival_ult_1: Accion | "ninguna";
  rival_ult_2: Accion | "ninguna";
  rival_ult_3: Accion | "ninguna";
  mi_ult_1: Accion | "ninguna";
  mi_ult_2: Accion | "ninguna";
  mi_accion: Accion;
  accion_rival: Accion;
  resultado_combate: Resultado;
}

/** Valores de la columna `arena` (ruido). */
export const ARENAS = ["Capua", "Pompeya", "Roma", "Cartago"] as const;

/** Una celda del CSV publicado: puede venir sucia o vacía (null). */
export type Celda = string | number | null;

/** Una fila del CSV publicado, ya ensuciada. */
export type Fila = { [K in keyof FilaLimpia]: Celda };

/** Orden de las columnas en el CSV (contratos.md §1). */
export const COLUMNAS_CSV: (keyof FilaLimpia)[] = [
  "id_combate", "turno", "arena", "fecha", "gladiador",
  "mi_arma", "mi_armadura", "mi_fuerza", "mi_velocidad", "mi_defensa", "mi_vida_pct",
  "rival_arma", "rival_armadura", "rival_fuerza", "rival_velocidad", "rival_defensa",
  "rival_vida_pct", "rival_es_leon",
  "rival_ult_1", "rival_ult_2", "rival_ult_3", "mi_ult_1", "mi_ult_2",
  "mi_accion", "accion_rival", "resultado_combate",
];

/** Rangos válidos de las columnas numéricas (contratos.md §1). Fuera de ellos, el valor es imposible. */
export const RANGOS: Partial<Record<keyof FilaLimpia, readonly [number, number]>> = {
  turno: [1, 40],
  mi_fuerza: [0, 40],
  mi_velocidad: [0, 40],
  mi_defensa: [0, 40],
  mi_vida_pct: [0, 100],
  rival_fuerza: [0, 40],
  rival_velocidad: [0, 40],
  rival_defensa: [0, 40],
  rival_vida_pct: [0, 100],
};
