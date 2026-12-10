import type { Azar } from "./azar";

/** Acciones de un turno, en el orden de las clases del modelo (docs/contratos.md §2). */
export const ACCIONES = ["atacar", "fuerte", "defender"] as const;
export type Accion = (typeof ACCIONES)[number];

export const NOMBRES_ARMAS = ["espada", "lanza", "hacha", "tridente"] as const;
export type Arma = (typeof NOMBRES_ARMAS)[number];

export const NOMBRES_ARMADURAS = ["ligera", "media", "pesada"] as const;
export type Armadura = (typeof NOMBRES_ARMADURAS)[number];

export interface Stats {
  fuerza: number;
  /** Velocidad efectiva: arma + armadura + puntos. */
  velocidad: number;
  defensa: number;
}

/** Puntos libres repartidos entre los tres stats. */
export type Puntos = Stats;

/** Probabilidad que el decisor da a cada acción. */
export type Probabilidades = Record<Accion, number>;

/** Lo que se sabe de un gladiador al empezar un turno. */
export interface LadoVista {
  /** `null` = león. */
  arma: Arma | null;
  armadura: Armadura | null;
  stats: Stats;
  /** Vida al empezar el turno, de 0 a 100. */
  vidaPct: number;
  esLeon: boolean;
  /** Acciones de los turnos anteriores, de la más reciente a la más antigua. */
  ultimas: readonly Accion[];
}

/** Lo que ve un gladiador en un turno: su situación y la del rival. */
export interface VistaTurno {
  /** Número de turno, empezando en 1. */
  turno: number;
  yo: LadoVista;
  rival: LadoVista;
}

/**
 * Recibe lo que ve el gladiador y devuelve probabilidades por acción.
 * La acción que se ejecuta la elige el motor (ver `elegirAccion`).
 */
export type Decisor = (vista: VistaTurno, azar: Azar) => Probabilidades;

export interface Gladiador {
  id: string;
  nombre: string;
  /** `null` = león. */
  arma: Arma | null;
  armadura: Armadura | null;
  puntos: Puntos;
  decisor: Decisor;
  esLeon?: boolean;
}

export interface RegistroLado {
  accion: Accion;
  probabilidades: Probabilidades;
  danioRecibido: number;
  /** Vida al terminar el turno. */
  vida: number;
  /** Si este turno golpeaba con furia. */
  furia: boolean;
  /** Multiplicador de fatiga de la acción de este turno (1, 0,8 o 0,6). */
  fatiga: number;
}

export interface RegistroTurno {
  turno: number;
  a: RegistroLado;
  b: RegistroLado;
}

export type ResultadoCombate = "a" | "b" | "empate";
export type MotivoFin = "ko" | "limite" | "doble_ko";

export interface RegistroCombate {
  /** Vida con la que empieza cada uno (el león empieza con más). */
  vidaInicial: { a: number; b: number };
  turnos: RegistroTurno[];
  resultado: ResultadoCombate;
  motivo: MotivoFin;
}
