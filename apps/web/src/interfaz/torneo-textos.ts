/** Frases del torneo para las páginas del equipo, del admin y la arena. Funciones puras. */
import type { EtapaTorneo, Ronda } from "@coliseo/motor";
import type { CombateDelTorneo } from "./tipos";

export function nombreDeRonda(ronda: Ronda): string {
  return ronda === 3 ? "Final" : `Ronda ${ronda}`;
}

/** Un combate ya jugado, en una frase. `nombreDe` da el nombre del gladiador de un equipo. */
export function fraseDeCombate(combate: CombateDelTorneo, nombreDe: (equipoId: string) => string): string {
  const a = nombreDe(combate.a);
  const contraElLeon = combate.b === null;
  const b = combate.b === null ? "el León" : nombreDe(combate.b);
  const turnos = `en ${combate.turnos} ${combate.turnos === 1 ? "turno" : "turnos"}`;

  if (combate.resultado === "empate") {
    return `🤝 ${a} y ${b} empatan (${combate.vidaA} a ${combate.vidaB} de vida, ${turnos}).`;
  }
  if (combate.resultado === "a") {
    const rival = contraElLeon ? "al León" : `a ${b}`;
    return `🏆 ${a} vence ${rival} (${combate.vidaA} a ${combate.vidaB} de vida, ${turnos}).`;
  }
  const ganador = contraElLeon ? "🦁 El León" : `🏆 ${b}`;
  return `${ganador} vence a ${a} (${combate.vidaB} a ${combate.vidaA} de vida, ${turnos}).`;
}

/** Las rondas que se van a jugar: «Ronda 1 (8 gladiadores) → Final (2 gladiadores)». */
export function fraseDelPlan(plan: readonly EtapaTorneo[]): string {
  return plan.map((etapa) => `${nombreDeRonda(etapa.ronda)} (${etapa.participantes} gladiadores)`).join(" → ");
}

export function medallaDePuesto(puesto: number): string {
  return ["🥇", "🥈", "🥉"][puesto - 1] ?? "";
}
