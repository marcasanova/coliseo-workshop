import { describe, expect, it } from "vitest";
import {
  esFase,
  faseAnterior,
  faseDeRonda,
  FASES,
  NOMBRE_FASE,
  permite,
  rondaDeFase,
  siguienteFase,
  type Accion,
  type Fase,
} from "./fases";

describe("fases (docs/web.md §5)", () => {
  it("son nueve, en el orden del taller", () => {
    expect(FASES).toEqual([
      "preparacion",
      "entrenamiento",
      "mercado_cerrado",
      "ronda_1",
      "bonus_1",
      "ronda_2",
      "bonus_2",
      "final",
      "premios",
    ]);
  });

  // La tabla de docs/web.md §5, fila a fila.
  const tabla: Array<[Fase, Accion[]]> = [
    ["preparacion", []],
    ["entrenamiento", ["enviar_modelo", "forja", "sparring"]],
    ["mercado_cerrado", []],
    ["ronda_1", []],
    ["bonus_1", ["bonus"]],
    ["ronda_2", []],
    ["bonus_2", ["bonus"]],
    ["final", []],
    ["premios", []],
  ];
  const acciones: Accion[] = ["enviar_modelo", "forja", "sparring", "bonus"];

  it.each(tabla)("en %s solo se permite: %j", (fase, permitidas) => {
    for (const accion of acciones) {
      expect(permite(fase, accion), `${fase} / ${accion}`).toBe(permitidas.includes(accion));
    }
  });

  it("la tabla cubre todas las fases", () => {
    expect(tabla.map(([fase]) => fase)).toEqual([...FASES]);
  });

  it("reconoce si un texto es una fase", () => {
    expect(esFase("entrenamiento")).toBe(true);
    expect(esFase("merienda")).toBe(false);
    expect(esFase(undefined)).toBe(false);
  });
});

describe("orden de las fases según el número de equipos (docs/torneo.md §1)", () => {
  const antes: Fase[] = ["preparacion", "entrenamiento", "mercado_cerrado"];

  /** Todas las fases por las que se pasa, avanzando desde la primera. */
  function recorrido(equipos: number): Fase[] {
    const fases: Fase[] = ["preparacion"];
    for (let fase = siguienteFase("preparacion", equipos); fase; fase = siguienteFase(fase, equipos)) {
      fases.push(fase);
    }
    return fases;
  }

  it("con 7 o más equipos se juegan las tres rondas", () => {
    for (const equipos of [7, 10, 30]) {
      expect(recorrido(equipos)).toEqual([...FASES]);
    }
  });

  it("de 4 a 6 equipos se salta la ronda 2: de los puntos extra se pasa a la final", () => {
    for (const equipos of [4, 5, 6]) {
      expect(recorrido(equipos)).toEqual([...antes, "ronda_1", "bonus_1", "final", "premios"]);
    }
  });

  it("con 2 o 3 equipos se juega solo la final", () => {
    for (const equipos of [2, 3]) {
      expect(recorrido(equipos)).toEqual([...antes, "final", "premios"]);
    }
  });

  it("con menos de 2 equipos no se puede pasar del mercado cerrado", () => {
    expect(siguienteFase("entrenamiento", 1)).toBe("mercado_cerrado");
    expect(siguienteFase("mercado_cerrado", 1)).toBeNull();
    expect(siguienteFase("mercado_cerrado", 0)).toBeNull();
  });

  it("después de los premios no hay nada", () => {
    expect(siguienteFase("premios", 10)).toBeNull();
  });

  it("solo se puede volver atrás antes de que empiece el torneo", () => {
    expect(faseAnterior("preparacion")).toBeNull();
    expect(faseAnterior("entrenamiento")).toBe("preparacion");
    expect(faseAnterior("mercado_cerrado")).toBe("entrenamiento");
    for (const fase of ["ronda_1", "bonus_1", "ronda_2", "bonus_2", "final", "premios"] as const) {
      expect(faseAnterior(fase), fase).toBeNull();
    }
  });

  it("cada fase de combates es una ronda del torneo", () => {
    expect(rondaDeFase("ronda_1")).toBe(1);
    expect(rondaDeFase("ronda_2")).toBe(2);
    expect(rondaDeFase("final")).toBe(3);
    for (const fase of ["preparacion", "entrenamiento", "mercado_cerrado", "bonus_1", "bonus_2", "premios"] as const) {
      expect(rondaDeFase(fase), fase).toBeNull();
    }
    expect([1, 2, 3].map((ronda) => faseDeRonda(ronda as 1 | 2 | 3))).toEqual(["ronda_1", "ronda_2", "final"]);
  });

  it("cada fase tiene un nombre para enseñar", () => {
    for (const fase of FASES) {
      expect(NOMBRE_FASE[fase].length, fase).toBeGreaterThan(3);
    }
    expect(NOMBRE_FASE.mercado_cerrado).toBe("Mercado cerrado");
    expect(NOMBRE_FASE.bonus_1).toBe("Puntos extra (1)");
  });
});
