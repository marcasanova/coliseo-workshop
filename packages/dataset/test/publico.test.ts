import { describe, expect, it } from "vitest";
import { DATASET, generarPublico } from "../src/publico";
import { criterioDuracion, criterioEquilibrio, criterioTrampa } from "../src/validar";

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

  // Los criterios de docs/dataset.md §8 que se miran sin modelos. Están aquí, y no solo en
  // `pnpm --filter dataset validar`, para que un cambio de reglas que los rompa pare la CI.
  describe("cumple los criterios que se miran con los datos", () => {
    it("3. la trampa: con los datos sucios la hacha parece la mejor arma; con los limpios, no", () => {
      const { ok, detalle } = criterioTrampa(primera.limpias, primera.sucias);
      expect(ok, detalle).toBe(true);
    });

    it("4. equilibrio: ninguna combinación de arma y armadura gana demasiado", () => {
      const { ok, detalle } = criterioEquilibrio(primera.limpias);
      expect(ok, detalle).toBe(true);
    });

    it("5. duración: los combates no son ni muy cortos ni muy largos", () => {
      const { ok, detalle } = criterioDuracion(primera.combates.map((c) => c.turnos));
      expect(ok, detalle).toBe(true);
    });
  });
});
