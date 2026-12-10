import { describe, expect, it } from "vitest";
import { DATASET, generarPublico } from "../src/publico";

describe("generarPublico", () => {
  const primera = generarPublico();

  it("da siempre el mismo dataset, para que `generar` y `validar` miren lo mismo", () => {
    const segunda = generarPublico();
    expect(JSON.stringify(segunda.limpias)).toBe(JSON.stringify(primera.limpias));
    expect(JSON.stringify(segunda.sucias)).toBe(JSON.stringify(primera.sucias));
  });

  it("tiene los combates previstos y el sucio es el limpio con más filas (los duplicados)", () => {
    expect(primera.combates).toHaveLength(DATASET.combates);
    expect(primera.sucias.length).toBe(primera.limpias.length + primera.informe.filasDuplicadas);
  });
});
