/**
 * Un combate del dataset: se simula con el motor y se convierte en filas del CSV (docs/dataset.md §6).
 *
 * Cada fila es exactamente lo que el motor enseñó a un gladiador al empezar el turno,
 * más lo que hicieron los dos en ese turno y cómo acabó el combate. Para no recalcular
 * nada por nuestra cuenta, se apunta la vista que recibe cada decisor.
 */
import {
  leon,
  REGLAS_DEL_DATASET,
  simularCombate,
  type Accion,
  type Gladiador,
  type RegistroCombate,
  type ResultadoCombate,
  type VistaTurno,
} from "@coliseo/motor";
import type { FilaLimpia, Resultado } from "./columnas";

export interface Combate {
  id: number;
  /** Ruido: no influye en nada. */
  arena: string;
  /** Ruido, en formato AAAA-MM-DD. */
  fecha: string;
  a: Gladiador;
  /** El rival: otro gladiador o el león. */
  b: Gladiador;
  semilla: number;
}

/** El león: sin arma ni armadura, con sus propios stats y su ciclo fijo (lo pone el motor). */
export function crearLeon(): Gladiador {
  return {
    id: "leon",
    nombre: "León",
    arma: null,
    armadura: null,
    puntos: { fuerza: 0, velocidad: 0, defensa: 0 },
    decisor: leon(),
    esLeon: true,
  };
}

/** Simula el combate y devuelve su registro y sus filas: dos por turno, o una contra el león. */
export function jugarCombate(combate: Combate): { registro: RegistroCombate; filas: FilaLimpia[] } {
  const vistas: Record<"a" | "b", VistaTurno[]> = { a: [], b: [] };
  // Con las armas, el límite de turnos y el león de cuando se apuntaron los combates
  // (REGLAS_DEL_DATASET): así el CSV y el test oculto no cambian cuando se reequilibra el juego.
  const registro = simularCombate(apuntando(combate.a, vistas.a), apuntando(combate.b, vistas.b), {
    semilla: combate.semilla,
    armas: REGLAS_DEL_DATASET.armas,
    maxTurnos: REGLAS_DEL_DATASET.maxTurnos,
    danioLeon: REGLAS_DEL_DATASET.danioLeon,
  });

  const filas: FilaLimpia[] = [];
  registro.turnos.forEach((turno, i) => {
    for (const [yo, rival] of [["a", "b"], ["b", "a"]] as const) {
      if (combate[yo].esLeon) continue; // el león no tiene filas propias
      const vista = vistas[yo][i];
      if (vista === undefined) throw new Error(`Falta la vista del turno ${turno.turno}.`);
      filas.push(
        crearFila(combate, combate[yo], vista, {
          miAccion: turno[yo].accion,
          accionRival: turno[rival].accion,
          resultado: resultadoPara(yo, registro.resultado),
        }),
      );
    }
  });
  return { registro, filas };
}

/** El mismo gladiador, pero apuntando en `vistas` lo que ve cada vez que decide. No cambia cómo decide. */
function apuntando(gladiador: Gladiador, vistas: VistaTurno[]): Gladiador {
  return {
    ...gladiador,
    decisor: (vista, azar) => {
      vistas.push(vista);
      return gladiador.decisor(vista, azar);
    },
  };
}

function crearFila(
  combate: Combate,
  gladiador: Gladiador,
  { turno, yo, rival }: VistaTurno,
  despues: { miAccion: Accion; accionRival: Accion; resultado: Resultado },
): FilaLimpia {
  if (yo.arma === null || yo.armadura === null) {
    throw new Error("Solo los gladiadores tienen filas: el león no.");
  }
  return {
    id_combate: combate.id,
    turno,
    arena: combate.arena,
    fecha: combate.fecha,
    gladiador: gladiador.nombre,
    mi_arma: yo.arma,
    mi_armadura: yo.armadura,
    mi_fuerza: yo.stats.fuerza,
    mi_velocidad: yo.stats.velocidad,
    mi_defensa: yo.stats.defensa,
    mi_vida_pct: unDecimal(yo.vidaPct),
    rival_arma: rival.arma ?? "ninguna",
    rival_armadura: rival.armadura ?? "ninguna",
    rival_fuerza: rival.stats.fuerza,
    rival_velocidad: rival.stats.velocidad,
    rival_defensa: rival.stats.defensa,
    rival_vida_pct: unDecimal(rival.vidaPct),
    rival_es_leon: rival.esLeon ? 1 : 0,
    rival_ult_1: rival.ultimas[0] ?? "ninguna",
    rival_ult_2: rival.ultimas[1] ?? "ninguna",
    rival_ult_3: rival.ultimas[2] ?? "ninguna",
    mi_ult_1: yo.ultimas[0] ?? "ninguna",
    mi_ult_2: yo.ultimas[1] ?? "ninguna",
    mi_accion: despues.miAccion,
    accion_rival: despues.accionRival,
    resultado_combate: despues.resultado,
  };
}

function resultadoPara(lado: "a" | "b", resultado: ResultadoCombate): Resultado {
  if (resultado === "empate") return "empate";
  return resultado === lado ? "victoria" : "derrota";
}

/**
 * La vida de un gladiador (sobre 200) siempre sale con 0 o 1 decimal, pero la del león
 * (sobre 300) daría cosas como 33.333333333333336. En el CSV va con un decimal.
 */
function unDecimal(valor: number): number {
  return Math.round(valor * 10) / 10;
}
