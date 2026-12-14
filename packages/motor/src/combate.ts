import { crearAzar } from "./azar";
import { resolverChoque } from "./choque";
import { eficaciaPorFatiga, elegirAccion } from "./fatiga";
import { ARMAS, FURIA, LEON, MAX_TURNOS, VIDA_INICIAL } from "./reglas";
import { statsDeGladiador } from "./stats";
import type {
  Accion,
  Arma,
  Gladiador,
  LadoVista,
  MotivoFin,
  RegistroCombate,
  RegistroTurno,
  ResultadoCombate,
  Stats,
} from "./tipos";

export interface OpcionesCombate {
  /** Con la misma semilla, el combate es idéntico. */
  semilla: number;
  /** Vida de un gladiador (el león tiene 1,5 veces más). Por defecto, 200. */
  vidaInicial?: number;
  /** Por defecto, MAX_TURNOS (100). */
  maxTurnos?: number;
  /** Stats de cada arma. Por defecto, las del juego (ARMAS); el dataset usa las suyas (REGLAS_DEL_DATASET). */
  armas?: Readonly<Record<Arma, Stats>>;
  /** Cuánto más pega el león. Por defecto, el del juego (LEON.multiplicadorDanio); el dataset usa el suyo. */
  danioLeon?: number;
}

/** Estado de un combatiente durante el combate. */
interface Lado {
  gladiador: Gladiador;
  stats: Stats;
  esLeon: boolean;
  vidaMaxima: number;
  vida: number;
  /** Acciones ya hechas, de la más reciente a la más antigua. */
  ultimas: Accion[];
}

function crearLado(gladiador: Gladiador, vidaInicial: number, armas: Readonly<Record<Arma, Stats>>): Lado {
  const esLeon = gladiador.esLeon === true;
  const vidaMaxima = esLeon ? vidaInicial * LEON.multiplicadorVida : vidaInicial;
  return {
    gladiador,
    stats: statsDeGladiador(gladiador, armas),
    esLeon,
    vidaMaxima,
    vida: vidaMaxima,
    ultimas: [],
  };
}

function vistaDe(lado: Lado): LadoVista {
  return {
    arma: lado.gladiador.arma,
    armadura: lado.gladiador.armadura,
    stats: { ...lado.stats },
    vidaPct: (lado.vida / lado.vidaMaxima) * 100,
    esLeon: lado.esLeon,
    ultimas: [...lado.ultimas],
  };
}

/**
 * Simula un combate completo y devuelve su registro turno a turno.
 *
 * Es determinista: los mismos gladiadores con la misma semilla dan el mismo registro.
 * Todo el azar sale de un único generador, que en cada turno se consume en este orden:
 *
 *   1. el decisor de A (si usa azar)
 *   2. el decisor de B (si usa azar)
 *   3. el golpe de A, si lo hay
 *   4. el golpe de B, si lo hay
 *
 * Los dos deciden con lo que había al empezar el turno, sin ver la acción del otro.
 * La furia y el % de vida se miden con la vida al empezar el turno.
 */
export function simularCombate(
  a: Gladiador,
  b: Gladiador,
  opciones: OpcionesCombate,
): RegistroCombate {
  const {
    semilla,
    vidaInicial = VIDA_INICIAL,
    maxTurnos = MAX_TURNOS,
    armas = ARMAS,
    danioLeon = LEON.multiplicadorDanio,
  } = opciones;
  if (!Number.isFinite(semilla)) {
    throw new Error("La semilla del combate tiene que ser un número.");
  }
  if (!Number.isFinite(vidaInicial) || vidaInicial <= 0) {
    throw new Error("La vida inicial tiene que ser mayor que 0.");
  }
  if (!Number.isInteger(maxTurnos) || maxTurnos < 1) {
    throw new Error("El máximo de turnos tiene que ser un entero mayor que 0.");
  }

  const azar = crearAzar(semilla);
  const ladoA = crearLado(a, vidaInicial, armas);
  const ladoB = crearLado(b, vidaInicial, armas);
  const turnos: RegistroTurno[] = [];

  for (let turno = 1; turno <= maxTurnos; turno++) {
    const vistaA = vistaDe(ladoA);
    const vistaB = vistaDe(ladoB);

    const probabilidadesA = { ...a.decisor({ turno, yo: vistaA, rival: vistaB }, azar) };
    const probabilidadesB = { ...b.decisor({ turno, yo: vistaB, rival: vistaA }, azar) };

    const accionA = elegirAccion(probabilidadesA, ladoA.ultimas);
    const accionB = elegirAccion(probabilidadesB, ladoB.ultimas);

    const combatienteA = {
      stats: ladoA.stats,
      accion: accionA,
      fatiga: eficaciaPorFatiga(accionA, ladoA.ultimas),
      furia: ladoA.vida < FURIA.umbral * ladoA.vidaMaxima,
      esLeon: ladoA.esLeon,
    };
    const combatienteB = {
      stats: ladoB.stats,
      accion: accionB,
      fatiga: eficaciaPorFatiga(accionB, ladoB.ultimas),
      furia: ladoB.vida < FURIA.umbral * ladoB.vidaMaxima,
      esLeon: ladoB.esLeon,
    };

    const { danioA, danioB } = resolverChoque(combatienteA, combatienteB, azar, danioLeon);
    ladoA.vida = Math.max(0, ladoA.vida - danioA);
    ladoB.vida = Math.max(0, ladoB.vida - danioB);
    ladoA.ultimas.unshift(accionA);
    ladoB.ultimas.unshift(accionB);

    turnos.push({
      turno,
      a: {
        accion: accionA,
        probabilidades: probabilidadesA,
        danioRecibido: danioA,
        vida: ladoA.vida,
        furia: combatienteA.furia,
        fatiga: combatienteA.fatiga,
      },
      b: {
        accion: accionB,
        probabilidades: probabilidadesB,
        danioRecibido: danioB,
        vida: ladoB.vida,
        furia: combatienteB.furia,
        fatiga: combatienteB.fatiga,
      },
    });

    if (ladoA.vida <= 0 || ladoB.vida <= 0) {
      break;
    }
  }

  let resultado: ResultadoCombate;
  let motivo: MotivoFin;
  if (ladoA.vida <= 0 && ladoB.vida <= 0) {
    resultado = "empate";
    motivo = "doble_ko";
  } else if (ladoA.vida <= 0 || ladoB.vida <= 0) {
    resultado = ladoA.vida > 0 ? "a" : "b";
    motivo = "ko";
  } else {
    // Límite de turnos: gana quien tiene más vida.
    resultado = ladoA.vida > ladoB.vida ? "a" : ladoB.vida > ladoA.vida ? "b" : "empate";
    motivo = "limite";
  }

  return {
    vidaInicial: { a: ladoA.vidaMaxima, b: ladoB.vidaMaxima },
    turnos,
    resultado,
    motivo,
  };
}
