import { describe, expect, it } from "vitest";
import { ACCIONES } from "../src/index";

describe("acciones", () => {
  it("son las tres clases del modelo, en el orden del contrato", () => {
    // docs/contratos.md §2: clases de salida, en este orden.
    expect(ACCIONES).toEqual(["atacar", "fuerte", "defender"]);
  });
});
