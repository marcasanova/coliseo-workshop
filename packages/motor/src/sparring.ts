/**
 * Sparring: los rivales de entrenamiento y el resumen de un combate visto desde un lado.
 */
import { botDificil, botFacil, botMedio, leon } from "./decisores";
import type { ModeloJson } from "./evaluador";
import { CONTRA, SPARRING } from "./reglas";
import type { Gladiador, RegistroCombate } from "./tipos";

export const BOTS = ["facil", "medio", "dificil", "leon"] as const;
export type Bot = (typeof BOTS)[number];

export function esBot(valor: unknown): valor is Bot {
  return BOTS.some((bot) => bot === valor);
}

const NOMBRE_BOT: Record<Bot, string> = {
  facil: "Bot fácil",
  medio: "Bot medio",
  dificil: "Bot difícil",
  leon: "León",
};

/**
 * El gladiador de un bot de sparring. El difícil juega con un modelo de referencia,
 * que se pasa desde fuera para que el motor no dependa de ningún archivo.
 */
export function gladiadorDeBot(bot: Bot, modeloDeReferencia?: ModeloJson): Gladiador {
  const base = { id: `bot-${bot}`, nombre: NOMBRE_BOT[bot] };
  if (bot === "leon") {
    return {
      ...base,
      arma: null,
      armadura: null,
      puntos: { fuerza: 0, velocidad: 0, defensa: 0 },
      decisor: leon(),
      esLeon: true,
    };
  }

  const { arma, armadura, puntos } = SPARRING[bot];
  const equipo = { ...base, arma, armadura, puntos: { ...puntos } };
  if (bot === "facil") {
    return { ...equipo, decisor: botFacil() };
  }
  if (bot === "medio") {
    return { ...equipo, decisor: botMedio() };
  }
  if (!modeloDeReferencia) {
    throw new Error("El bot difícil necesita un modelo de referencia.");
  }
  return { ...equipo, decisor: botDificil(modeloDeReferencia) };
}

type Lado = "a" | "b";

/**
 * Turnos en los que ese lado hizo justo la acción que gana a la del rival.
 * Cuenta la acción ejecutada, que es la que se ve en el combate.
 */
export function jugadasAcertadas(registro: RegistroCombate, lado: Lado): number {
  const rival: Lado = lado === "a" ? "b" : "a";
  return registro.turnos.filter((turno) => turno[lado].accion === CONTRA[turno[rival].accion]).length;
}

export interface ResumenCombate {
  resultado: "victoria" | "derrota" | "empate";
  /** Vida con la que ese lado termina el combate. */
  vidaFinal: number;
  turnos: number;
  aciertos: number;
}

/** El combate contado desde uno de los dos lados. */
export function resumenDe(registro: RegistroCombate, lado: Lado): ResumenCombate {
  const ultimo = registro.turnos[registro.turnos.length - 1];
  return {
    resultado:
      registro.resultado === "empate" ? "empate" : registro.resultado === lado ? "victoria" : "derrota",
    vidaFinal: ultimo ? ultimo[lado].vida : registro.vidaInicial[lado],
    turnos: registro.turnos.length,
    aciertos: jugadasAcertadas(registro, lado),
  };
}
