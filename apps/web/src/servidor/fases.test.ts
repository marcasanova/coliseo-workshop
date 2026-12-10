import { describe, expect, it } from "vitest";
import { esFase, FASES, permite, type Accion, type Fase } from "./fases";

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
