import type { EtapaTorneo } from "@coliseo/motor";
import { describe, expect, it } from "vitest";
import { fraseDeCombate, fraseDelPlan, medallaDePuesto, nombreDeRonda } from "./torneo-textos";
import type { CombateDelTorneo } from "./tipos";

const NOMBRES: Record<string, string> = { e1: "Lobo", e2: "Hiena" };
const nombreDe = (equipoId: string) => NOMBRES[equipoId] ?? "?";

function combate(cambios: Partial<CombateDelTorneo>): CombateDelTorneo {
  return {
    id: "c1",
    orden: 1,
    a: "e1",
    b: "e2",
    resultado: "a",
    vidaA: 120,
    vidaB: 0,
    vidaInicial: 200,
    turnos: 14,
    semilla: 1,
    ...cambios,
  };
}

describe("nombreDeRonda", () => {
  it("la tercera ronda es la final", () => {
    expect([nombreDeRonda(1), nombreDeRonda(2), nombreDeRonda(3)]).toEqual(["Ronda 1", "Ronda 2", "Final"]);
  });
});

describe("fraseDeCombate", () => {
  it("gana el primero", () => {
    expect(fraseDeCombate(combate({}), nombreDe)).toBe("🏆 Lobo vence a Hiena (120 a 0 de vida, en 14 turnos).");
  });

  it("gana el segundo: el ganador va delante, con su vida", () => {
    expect(fraseDeCombate(combate({ resultado: "b", vidaA: 0, vidaB: 35, turnos: 9 }), nombreDe)).toBe(
      "🏆 Hiena vence a Lobo (35 a 0 de vida, en 9 turnos).",
    );
  });

  it("empate", () => {
    expect(fraseDeCombate(combate({ resultado: "empate", vidaA: 50, vidaB: 50, turnos: 40 }), nombreDe)).toBe(
      "🤝 Lobo y Hiena empatan (50 a 50 de vida, en 40 turnos).",
    );
  });

  it("contra el león: gana el gladiador", () => {
    expect(fraseDeCombate(combate({ b: null, vidaA: 10, vidaB: 0, turnos: 30 }), nombreDe)).toBe(
      "🏆 Lobo vence al León (10 a 0 de vida, en 30 turnos).",
    );
  });

  it("contra el león: gana el león", () => {
    expect(fraseDeCombate(combate({ b: null, resultado: "b", vidaA: 0, vidaB: 140, turnos: 12 }), nombreDe)).toBe(
      "🦁 El León vence a Lobo (140 a 0 de vida, en 12 turnos).",
    );
  });

  it("contra el león: empate", () => {
    expect(fraseDeCombate(combate({ b: null, resultado: "empate", vidaA: 0, vidaB: 0, turnos: 20 }), nombreDe)).toBe(
      "🤝 Lobo y el León empatan (0 a 0 de vida, en 20 turnos).",
    );
  });

  it("un combate de un solo turno va en singular", () => {
    expect(fraseDeCombate(combate({ turnos: 1 }), nombreDe)).toBe("🏆 Lobo vence a Hiena (120 a 0 de vida, en 1 turno).");
  });
});

describe("fraseDelPlan", () => {
  const etapa = (ronda: 1 | 2 | 3, participantes: number, conLeon = false): EtapaTorneo => ({
    ronda,
    participantes,
    subrondas: 3,
    puntosLibres: 5,
    conLeon,
  });

  it("enumera las rondas con sus gladiadores", () => {
    expect(fraseDelPlan([etapa(1, 9, true), etapa(2, 4), etapa(3, 2)])).toBe(
      "Ronda 1 (9 gladiadores) → Ronda 2 (4 gladiadores) → Final (2 gladiadores)",
    );
  });

  it("un torneo corto solo tiene final", () => {
    expect(fraseDelPlan([etapa(3, 2)])).toBe("Final (2 gladiadores)");
  });

  it("sin plan no dice nada", () => {
    expect(fraseDelPlan([])).toBe("");
  });
});

describe("medallaDePuesto", () => {
  it("oro, plata y bronce para los tres primeros", () => {
    expect([1, 2, 3, 4, 10].map(medallaDePuesto)).toEqual(["🥇", "🥈", "🥉", "", ""]);
  });
});
