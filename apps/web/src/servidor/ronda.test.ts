import { PUNTOS_EXTRA_POR_RONDA, type ResultadoCombate, type Ronda } from "@coliseo/motor";
import { describe, expect, it } from "vitest";
import { plazasDe, puntosEnRonda, puntosExtraAutomaticos, situacionDe, type CombateJugado } from "./ronda";
import type { PuntosExtra } from "./torneo-datos";

/** Un combate de subronda. `b = null` es el león. */
function combate(
  subronda: number,
  a: string,
  b: string | null,
  resultado: ResultadoCombate,
  cambios: Partial<CombateJugado> = {},
): CombateJugado {
  return { esDesempate: false, subronda, a, b, resultado, vidaA: 50, vidaB: 0, semilla: 1, ...cambios };
}

const desempate = (tanda: number, a: string, b: string, resultado: ResultadoCombate, vidas = [30, 0]) =>
  combate(tanda, a, b, resultado, { esDesempate: true, vidaA: vidas[0] ?? 0, vidaB: vidas[1] ?? 0 });

/** Las 5 subrondas de una ronda 1 en las que cada equipo gana al león las veces indicadas. */
function ronda1(victorias: Record<string, number>): CombateJugado[] {
  return [1, 2, 3, 4, 5].flatMap((subronda) =>
    Object.entries(victorias).map(([id, veces]) => combate(subronda, id, null, subronda <= veces ? "a" : "b")),
  );
}

describe("plazasDe: cuántos pasan de una ronda", () => {
  it("con 10 equipos: 5 pasan a la ronda 2 y 3 a la final", () => {
    expect(plazasDe(1, 10)).toBe(5);
    expect(plazasDe(2, 10)).toBe(3);
  });

  it("con 5 equipos no hay ronda 2: de la ronda 1 pasan 3 a la final", () => {
    expect(plazasDe(1, 5)).toBe(3);
  });

  it("en la final importan todos los puestos", () => {
    for (const equipos of [2, 3, 5, 10]) {
      expect(plazasDe(3, equipos)).toBe("todas");
    }
  });
});

describe("situacionDe: cómo va una ronda", () => {
  const ids = ["a", "b", "c", "d"];

  it("sin combates: nada jugado, todos a cero y en el orden de entrada", () => {
    const situacion = situacionDe(1, ids, [], 4);
    expect(situacion).toMatchObject({
      ronda: 1,
      ids,
      totalSubrondas: 5,
      subrondasJugadas: 0,
      completa: false,
      plazas: 3,
      orden: ids,
      pendientes: [],
      tandas: 0,
    });
    expect(situacion.clasificacion.map((fila) => [fila.id, fila.puntos])).toEqual([
      ["a", 0],
      ["b", 0],
      ["c", 0],
      ["d", 0],
    ]);
  });

  it("a medias: clasifica por puntos y no pide desempates aunque haya empates", () => {
    const situacion = situacionDe(
      1,
      ids,
      [combate(1, "a", "b", "b"), combate(1, "c", "d", "empate"), combate(2, "b", "d", "a"), combate(2, "a", "c", "empate")],
      4,
    );
    expect(situacion.subrondasJugadas).toBe(2);
    expect(situacion.completa).toBe(false);
    expect(situacion.pendientes).toEqual([]);
    expect(situacion.orden).toEqual(["b", "c", "a", "d"]);
    expect(situacion.clasificacion.map((fila) => [fila.id, fila.puntos])).toEqual([
      ["b", 6],
      ["c", 2],
      ["a", 1],
      ["d", 1],
    ]);
  });

  it("completa y sin empate en el corte: no hay desempate", () => {
    // 4 equipos, pasan 3: el empate entre a y b no decide nada.
    const situacion = situacionDe(1, ids, ronda1({ a: 4, b: 4, c: 2, d: 1 }), 4);
    expect(situacion.completa).toBe(true);
    expect(situacion.pendientes).toEqual([]);
    expect(situacion.orden).toEqual(["a", "b", "c", "d"]);
  });

  it("completa con empate en el corte: los empatados tienen que desempatar", () => {
    const situacion = situacionDe(1, ids, ronda1({ a: 5, b: 3, c: 1, d: 1 }), 4);
    expect(situacion.completa).toBe(true);
    expect(situacion.pendientes).toEqual([["c", "d"]]);
    expect(situacion.tandas).toBe(0);
  });

  it("con el desempate jugado, el empate queda resuelto y la clasificación sigue ese orden", () => {
    const combates = [...ronda1({ a: 5, b: 3, c: 1, d: 1 }), desempate(1, "c", "d", "b")];
    const situacion = situacionDe(1, ids, combates, 4);
    expect(situacion.pendientes).toEqual([]);
    expect(situacion.tandas).toBe(1);
    expect(situacion.orden).toEqual(["a", "b", "d", "c"]);
    // Los puntos de la clasificación son los de la ronda: el desempate no suma.
    expect(situacion.clasificacion.map((fila) => [fila.id, fila.puntos])).toEqual([
      ["a", 15],
      ["b", 9],
      ["d", 3],
      ["c", 3],
    ]);
    expect(situacion.subrondasJugadas).toBe(5);
  });

  it("si el desempate también acaba en empate, hay que jugar otra tanda", () => {
    const combates = [...ronda1({ a: 5, b: 3, c: 1, d: 1 }), desempate(1, "c", "d", "empate")];
    const situacion = situacionDe(1, ids, combates, 4);
    expect(situacion.pendientes).toEqual([["c", "d"]]);
    expect(situacion.tandas).toBe(1);
  });

  it("en la final, cualquier empate pide desempate", () => {
    const final: Ronda = 3;
    const finalistas = ["a", "b", "c"];
    const combates = [combate(1, "a", "b", "a"), combate(2, "b", "c", "a"), combate(3, "c", "a", "a")];
    const situacion = situacionDe(final, finalistas, combates, 3);
    expect(situacion).toMatchObject({ totalSubrondas: 3, completa: true, plazas: "todas" });
    expect(situacion.pendientes).toEqual([finalistas]);
  });
});

describe("puntosEnRonda: los puntos con los que se juega cada ronda", () => {
  const base = { fuerza: 2, velocidad: 3, defensa: 0 };
  const extras: PuntosExtra[] = [
    { equipoId: "a", fase: "bonus_1", puntos: { fuerza: 3, velocidad: 0, defensa: 0 }, automatico: false },
    { equipoId: "a", fase: "bonus_2", puntos: { fuerza: 0, velocidad: 1, defensa: 2 }, automatico: false },
    { equipoId: "b", fase: "bonus_1", puntos: { fuerza: 1, velocidad: 1, defensa: 1 }, automatico: true },
  ];

  it("la ronda 1 se juega con los puntos de la forja", () => {
    expect(puntosEnRonda(base, extras, "a", 1)).toEqual(base);
  });

  it("los puntos extra de la ronda 1 valen desde la ronda siguiente", () => {
    expect(puntosEnRonda(base, extras, "a", 2)).toEqual({ fuerza: 5, velocidad: 3, defensa: 0 });
  });

  it("en la final se suman todos", () => {
    expect(puntosEnRonda(base, extras, "a", 3)).toEqual({ fuerza: 5, velocidad: 4, defensa: 2 });
    // Con pocos equipos se salta la ronda 2: la final lleva solo los primeros puntos extra.
    expect(puntosEnRonda(base, extras, "b", 3)).toEqual({ fuerza: 3, velocidad: 4, defensa: 1 });
  });

  it("no mezcla los puntos de otro equipo", () => {
    expect(puntosEnRonda(base, extras, "c", 3)).toEqual(base);
  });
});

describe("puntosExtraAutomaticos: para quien no los reparte a tiempo", () => {
  it("reparte todos los puntos extra, a partes iguales", () => {
    const { fuerza, velocidad, defensa } = puntosExtraAutomaticos();
    expect(fuerza + velocidad + defensa).toBe(PUNTOS_EXTRA_POR_RONDA);
    expect(Math.max(fuerza, velocidad, defensa) - Math.min(fuerza, velocidad, defensa)).toBeLessThanOrEqual(1);
  });
});
