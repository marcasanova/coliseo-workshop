/**
 * Genera el dataset limpio: muchos combates de gladiadores históricos (docs/dataset.md §2 y §3).
 * Con la misma semilla sale siempre el mismo dataset.
 */
import {
  crearAzar,
  type Azar,
  type MotivoFin,
  type Personalidad,
  type ResultadoCombate,
} from "@coliseo/motor";
import { ARENAS, type FilaLimpia } from "./columnas";
import { crearLeon, jugarCombate } from "./combates";
import { crearGladiadorHistorico, GENERACION, type ConfigGeneracion } from "./gladiadores";

export interface OpcionesDataset {
  /** Número de combates. */
  combates: number;
  /** Probabilidad de que un combate sea contra el león. */
  probLeon: number;
  semilla: number;
}

/** Lo que pasó en cada combate. No va al CSV: sirve para validar el dataset. */
export interface InfoCombate {
  id: number;
  contraLeon: boolean;
  /** La personalidad oculta de cada uno (`null` = el león). */
  personalidades: { a: Personalidad; b: Personalidad | null };
  turnos: number;
  resultado: ResultadoCombate;
  motivo: MotivoFin;
}

/**
 * Para cada combate, el azar se consume en este orden: ¿contra el león?, gladiador A,
 * gladiador B (si no es el león), arena, fecha y semilla del combate.
 */
export function generarDataset(
  { combates, probLeon, semilla }: OpcionesDataset,
  config: ConfigGeneracion = GENERACION,
): { filas: FilaLimpia[]; combates: InfoCombate[] } {
  const azar = crearAzar(semilla);
  const filas: FilaLimpia[] = [];
  const info: InfoCombate[] = [];

  for (let id = 1; id <= combates; id++) {
    const contraLeon = azar.ocurre(probLeon);
    const a = crearGladiadorHistorico(azar, `${id}-a`, config);
    const b = contraLeon ? null : crearGladiadorHistorico(azar, `${id}-b`, config);
    // Dos gladiadores con el mismo nombre en un combate confundirían: el segundo es «II».
    if (b !== null && b.gladiador.nombre === a.gladiador.nombre) b.gladiador.nombre += " II";

    const { registro, filas: filasDelCombate } = jugarCombate({
      id,
      arena: azar.elegir(ARENAS),
      fecha: fechaAlAzar(azar),
      a: a.gladiador,
      b: b?.gladiador ?? crearLeon(),
      semilla: Math.floor(azar.siguiente() * 2 ** 32),
    });

    filas.push(...filasDelCombate);
    info.push({
      id,
      contraLeon,
      personalidades: { a: a.personalidad, b: b?.personalidad ?? null },
      turnos: registro.turnos.length,
      resultado: registro.resultado,
      motivo: registro.motivo,
    });
  }
  return { filas, combates: info };
}

/** Un día cualquiera de 2025, en formato AAAA-MM-DD. Es ruido. */
function fechaAlAzar(azar: Azar): string {
  const dia = Math.floor(azar.siguiente() * 365);
  const UN_DIA_EN_MS = 24 * 60 * 60 * 1000;
  return new Date(Date.UTC(2025, 0, 1) + dia * UN_DIA_EN_MS).toISOString().slice(0, 10);
}
