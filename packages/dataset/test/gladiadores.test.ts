import { crearAzar, PUNTOS_LIBRES } from "@coliseo/motor";
import { describe, expect, it } from "vitest";
import { crearGladiadorHistorico, GENERACION, type GladiadorHistorico } from "../src/gladiadores";

function muchos(n: number, semilla = 1, config = GENERACION): GladiadorHistorico[] {
  const azar = crearAzar(semilla);
  return Array.from({ length: n }, (_, i) => crearGladiadorHistorico(azar, `g${i}`, config));
}

const proporcion = <T>(lista: T[], cumple: (x: T) => boolean) => lista.filter(cumple).length / lista.length;

describe("crearGladiadorHistorico", () => {
  const MUCHOS = muchos(6000);

  it("reparte las personalidades según dataset.md §4", () => {
    for (const [tipo, p] of Object.entries(GENERACION.personalidades)) {
      expect(proporcion(MUCHOS, (g) => g.personalidad === tipo), tipo).toBeCloseTo(p, 1);
    }
  });

  it("con el equipo preferido siempre, cada personalidad lleva el suyo", () => {
    const siempre = muchos(500, 2, { ...GENERACION, probEquipoPreferido: 1 });
    for (const g of siempre) {
      const preferido = GENERACION.equipoPreferido[g.personalidad];
      if (preferido === null) continue; // el Imprevisible no tiene
      expect(preferido.armas).toContain(g.gladiador.arma);
      expect(preferido.armaduras).toContain(g.gladiador.armadura);
    }
  });

  it("el prudente alterna entre armadura media y pesada", () => {
    const siempre = muchos(500, 3, { ...GENERACION, probEquipoPreferido: 1 });
    const armaduras = new Set(siempre.filter((g) => g.personalidad === "prudente").map((g) => g.gladiador.armadura));
    expect([...armaduras].sort()).toEqual(["media", "pesada"]);
  });

  it("sin equipo preferido, el equipo es uniforme: cada arma ~25 %", () => {
    const nunca = muchos(4000, 4, { ...GENERACION, probEquipoPreferido: 0 });
    for (const arma of ["espada", "lanza", "hacha", "tridente"]) {
      expect(proporcion(nunca, (g) => g.gladiador.arma === arma), arma).toBeCloseTo(0.25, 1);
    }
  });

  it("con el 60 %, el equipo da pistas pero no lo delata todo", () => {
    // Un agresivo lleva lanza el 60 % por preferencia + el 40 % · 1/4 por azar = 70 %.
    const agresivos = MUCHOS.filter((g) => g.personalidad === "agresivo");
    expect(proporcion(agresivos, (g) => g.gladiador.arma === "lanza")).toBeCloseTo(0.7, 1);
  });

  it("reparte 5 puntos libres, y algunos tienen +3 o +6 de haber pasado de ronda", () => {
    const totales = MUCHOS.map((g) => {
      const { fuerza, velocidad, defensa } = g.gladiador.puntos;
      return fuerza + velocidad + defensa;
    });
    for (const total of totales) expect([PUNTOS_LIBRES, PUNTOS_LIBRES + 3, PUNTOS_LIBRES + 6]).toContain(total);
    for (const { extra, prob } of GENERACION.puntosExtra) {
      expect(proporcion(totales, (t) => t === PUNTOS_LIBRES + extra), `+${extra}`).toBeCloseTo(prob, 1);
    }
  });

  it("es un gladiador normal del motor, no un león, con nombre y decisor", () => {
    const [g] = MUCHOS as [GladiadorHistorico];
    expect(g.gladiador.id).toBe("g0");
    expect(g.gladiador.nombre.length).toBeGreaterThan(0);
    expect(g.gladiador.esLeon).toBeFalsy();
    expect(typeof g.gladiador.decisor).toBe("function");
  });

  it("con la misma semilla salen los mismos gladiadores", () => {
    const resumen = (lista: GladiadorHistorico[]) =>
      lista.map(({ personalidad, gladiador: { nombre, arma, armadura, puntos } }) => ({
        personalidad, nombre, arma, armadura, puntos,
      }));
    expect(resumen(muchos(50, 9))).toEqual(resumen(muchos(50, 9)));
    expect(resumen(muchos(50, 9))).not.toEqual(resumen(muchos(50, 10)));
  });
});
