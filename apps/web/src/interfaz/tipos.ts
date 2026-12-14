/**
 * La forma de lo que devuelve la API, vista desde las páginas (docs/web.md §3).
 */
import type {
  Algoritmo,
  Arma,
  Armadura,
  Bot,
  EtapaTorneo,
  Puntos,
  RegistroCombate,
  ResultadoCombate,
  Ronda,
  Stats,
} from "@coliseo/motor";
import type { Accion, Fase } from "@/servidor/fases";

export type Medallas = Record<Bot, boolean>;

export interface ForjaDeEquipo {
  nombre: string;
  color1: string;
  color2: string;
  grito: string;
  arma: Arma;
  armadura: Armadura;
  puntos: Puntos;
  stats: Stats;
}

/** `GET /api/equipo` */
export interface DatosDeEquipo {
  equipo: { id: string; nombre: string };
  fase: Fase;
  permisos: Record<Accion, boolean>;
  forja: ForjaDeEquipo | null;
  modeloActivoId: string | null;
  medallas: Medallas;
}

export interface ModeloDeBiblioteca {
  id: string;
  numero: number;
  nombre: string;
  algoritmo: Algoritmo;
  nombreAlgoritmo: string;
  /** De 0 a 1. */
  aciertoNotebook: number | null;
  /** De 0 a 1. */
  notaTestOculto: number | null;
  creadoEn: string;
  activo: boolean;
}

/** `GET /api/equipo/modelos` */
export interface DatosDeBiblioteca {
  modelos: ModeloDeBiblioteca[];
  modeloActivoId: string | null;
}

export interface FichaDeLuchador {
  nombre: string;
  arma: Arma | null;
  armadura: Armadura | null;
  stats: Stats;
  esLeon: boolean;
}

/** `POST /api/equipo/sparring` */
export interface DatosDeSparring {
  id: string;
  bot: Bot;
  semilla: number;
  resultado: "victoria" | "derrota" | "empate";
  vidaFinal: number;
  turnos: number;
  aciertos: number;
  registro: RegistroCombate;
  gladiador: FichaDeLuchador & { color1: string; color2: string; grito: string };
  rival: FichaDeLuchador;
  modelo: { id: string; numero: number; nombre: string };
  medallas: Medallas;
  medallaNueva: boolean;
}

export interface GladiadorDelTorneo {
  equipoId: string;
  /** Nombre del equipo. */
  equipo: string;
  /** Nombre del gladiador. */
  nombre: string;
  color1: string;
  color2: string;
  grito: string;
  arma: Arma;
  armadura: Armadura;
  /** Puntos de la forja más los puntos extra ganados. */
  puntos: Puntos;
  stats: Stats;
  modelo: { numero: number | null; nombre: string };
  forjaPorDefecto: boolean;
  modeloPorDefecto: boolean;
}

export interface CombateDelTorneo {
  id: string;
  orden: number;
  a: string;
  /** `null` = león. */
  b: string | null;
  resultado: ResultadoCombate;
  vidaA: number;
  vidaB: number;
  vidaInicial: number;
  turnos: number;
  semilla: number;
  /** Solo en la arena. */
  registro?: RegistroCombate;
}

export interface FilaDeClasificacion {
  equipoId: string;
  puntos: number;
  victorias: number;
  empates: number;
  derrotas: number;
  combates: number;
}

export interface RondaDelTorneo {
  ronda: Ronda;
  participantes: string[];
  totalSubrondas: number;
  subrondasJugadas: number;
  completa: boolean;
  /** Cuántos pasan; `null` en la final. */
  plazas: number | null;
  clasificacion: FilaDeClasificacion[];
  desempatesPendientes: string[][];
  tandasDeDesempate: number;
  ultimo: { esDesempate: boolean; subronda: number; combates: CombateDelTorneo[] } | null;
}

export type Siguiente =
  | { accion: "fase"; fase: Fase }
  | { accion: "subronda"; subronda: number }
  | { accion: "desempate"; tanda: number }
  | null;

/** `GET /api/admin/torneo` y `GET /api/arena/subronda` */
export interface DatosDelTorneo {
  fase: Fase;
  nombreFase: string;
  plan: EtapaTorneo[];
  gladiadores: GladiadorDelTorneo[];
  ronda: RondaDelTorneo | null;
  puntosExtra: {
    porRepartir: number;
    clasificados: string[];
    repartidos: Array<{ equipoId: string; puntos: Puntos; automatico: boolean }>;
  } | null;
  ranking: string[] | null;
  /** Solo para el admin. */
  siguiente?: Siguiente;
  /** Cómo va el torneo, en una frase. */
  mensaje: string;
}

/** `GET /api/equipo/torneo` */
export interface DatosDelTorneoDeEquipo extends DatosDelTorneo {
  equipoId: string;
  misPuntosExtra: { clasificado: boolean; puedeRepartir: boolean; puntos: Puntos | null };
}

export interface EquipoDeAdmin {
  id: string;
  nombre: string;
  /** `null` si el equipo se creó antes de guardar los códigos: hay que darle uno nuevo. */
  codigo: string | null;
  creadoEn: string;
  modelos: number;
  modeloActivo: { numero: number; nombre: string } | null;
  forja: { nombre: string; arma: string; armadura: string } | null;
  combatesDeSparring: number;
}

export interface ModeloDeAdmin extends ModeloDeBiblioteca {
  equipoId: string;
  equipo: string;
}
