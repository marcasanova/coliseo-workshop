/**
 * Reproductor de combates: convierte el registro que devuelve el motor en las escenas que
 * se enseñan una detrás de otra (sparring y arena). Es una función pura: no pinta nada ni
 * lleva el tiempo. El aspecto visual va encima, sin tocar esto.
 */
import {
  elegirAccion,
  type Accion,
  type MotivoFin,
  type RegistroCombate,
  type RegistroLado,
  type ResultadoCombate,
} from "@coliseo/motor";

export const NOMBRE_ACCION: Record<Accion, string> = {
  atacar: "Atacar",
  fuerte: "Fuerte",
  defender: "Defender",
};

/** Una probabilidad (de 0 a 1) escrita como «70 %». */
export function porcentaje(probabilidad: number): string {
  return `${Math.round(probabilidad * 100)} %`;
}

/** Cómo está un luchador al acabar un turno. */
export interface LadoDeEscena {
  /** Vida que le queda. */
  vida: number;
  vidaMaxima: number;
  /** De 0 a 100, para la barra de vida. Solo es 0 si ha caído. */
  vidaPct: number;
  /** Lo que ha hecho en este turno; `null` antes de empezar. */
  accion: Accion | null;
  /** Probabilidad que su modelo daba a esa acción. */
  probabilidad: number | null;
  /** La acción que su modelo veía más probable. Es otra si la fatiga la prohibía. */
  preferida: Accion | null;
  danioRecibido: number;
  furia: boolean;
  /** Eficacia de su acción por fatiga (1, 0,8 o 0,6). */
  fatiga: number;
  ko: boolean;
}

export interface Escena {
  /** 0 = antes de empezar; N = al acabar el turno N. */
  turno: number;
  a: LadoDeEscena;
  b: LadoDeEscena;
  /** Lo que ha pasado, en una frase. */
  texto: string;
}

export interface Reproduccion {
  escenas: Escena[];
  resultado: ResultadoCombate;
  motivo: MotivoFin;
  /** Nombre de quien gana; `null` si hay empate. */
  ganador: string | null;
  /** Cómo acaba el combate, en una frase. */
  desenlace: string;
}

type Quien = "a" | "b";

function vidaPct(vida: number, vidaMaxima: number): number {
  if (vida <= 0) return 0;
  return Math.max(1, Math.round((vida / vidaMaxima) * 100));
}

function ladoInicial(vidaMaxima: number): LadoDeEscena {
  return {
    vida: vidaMaxima,
    vidaMaxima,
    vidaPct: 100,
    accion: null,
    probabilidad: null,
    preferida: null,
    danioRecibido: 0,
    furia: false,
    fatiga: 1,
    ko: false,
  };
}

function ladoDeTurno(lado: RegistroLado, vidaMaxima: number): LadoDeEscena {
  return {
    vida: lado.vida,
    vidaMaxima,
    vidaPct: vidaPct(lado.vida, vidaMaxima),
    accion: lado.accion,
    probabilidad: lado.probabilidades[lado.accion],
    // Sin fatiga de por medio, el motor habría ejecutado la más probable.
    preferida: elegirAccion(lado.probabilidades, []),
    danioRecibido: lado.danioRecibido,
    furia: lado.furia,
    fatiga: lado.fatiga,
    ko: lado.vida <= 0,
  };
}

function fraseDeTurno(turno: number, a: RegistroLado, b: RegistroLado, nombres: Record<Quien, string>): string {
  const usa = (nombre: string, lado: RegistroLado) =>
    `${nombre} usa ${NOMBRE_ACCION[lado.accion]} (${porcentaje(lado.probabilidades[lado.accion])})`;

  let danio: string;
  if (a.danioRecibido > 0 && b.danioRecibido > 0) {
    danio = `${nombres.a} pierde ${a.danioRecibido} de vida y ${nombres.b} pierde ${b.danioRecibido}.`;
  } else if (a.danioRecibido > 0) {
    danio = `${nombres.a} pierde ${a.danioRecibido} de vida.`;
  } else if (b.danioRecibido > 0) {
    danio = `${nombres.b} pierde ${b.danioRecibido} de vida.`;
  } else {
    danio = "Nadie recibe daño.";
  }
  return `Turno ${turno}: ${usa(nombres.a, a)} y ${usa(nombres.b, b)}. ${danio}`;
}

function fraseFinal(registro: RegistroCombate, nombres: Record<Quien, string>, ultima: Escena): string {
  const turnos = registro.turnos.length;
  const ganador = registro.resultado === "empate" ? null : nombres[registro.resultado];

  if (registro.motivo === "doble_ko") {
    return `🤝 Empate: los dos caen en el turno ${turnos}.`;
  }
  if (registro.motivo === "ko" && ganador) {
    return `🏆 Gana ${ganador} por KO en el turno ${turnos}.`;
  }
  // Se acaban los turnos: que se note que se gana a los puntos, no por KO.
  if (registro.resultado === "empate") {
    return `⏱️ ¡Tiempo! Se acaban los ${turnos} turnos con la misma vida (${ultima.a.vida}): empate.`;
  }
  const perdedor: Quien = registro.resultado === "a" ? "b" : "a";
  return (
    `⏱️ ¡Tiempo! Se acaban los ${turnos} turnos y gana ${ganador}, con más vida ` +
    `(${ultima[registro.resultado].vida} contra ${ultima[perdedor].vida}).`
  );
}

/** Las escenas de un combate, de la presentación al último turno, y cómo acaba. */
export function reproducir(registro: RegistroCombate, nombres: Record<Quien, string>): Reproduccion {
  const escenas: Escena[] = [
    {
      turno: 0,
      a: ladoInicial(registro.vidaInicial.a),
      b: ladoInicial(registro.vidaInicial.b),
      texto: `${nombres.a} contra ${nombres.b}.`,
    },
  ];
  for (const { turno, a, b } of registro.turnos) {
    escenas.push({
      turno,
      a: ladoDeTurno(a, registro.vidaInicial.a),
      b: ladoDeTurno(b, registro.vidaInicial.b),
      texto: fraseDeTurno(turno, a, b, nombres),
    });
  }

  const ultima = escenas[escenas.length - 1] as Escena;
  return {
    escenas,
    resultado: registro.resultado,
    motivo: registro.motivo,
    ganador: registro.resultado === "empate" ? null : nombres[registro.resultado],
    desenlace: fraseFinal(registro, nombres, ultima),
  };
}
