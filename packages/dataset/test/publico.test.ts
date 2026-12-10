import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { aCsv } from "../src/csv";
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

  // El CSV que descargan los alumnos está subido al repo, dentro de la web. Si cambian las
  // reglas, la suciedad o las semillas hay que volver a generarlo: `pnpm --filter dataset generar`.
  it("el CSV publicado en la web es exactamente el que da el generador", () => {
    const publicado = fileURLToPath(new URL("../../../apps/web/public/datos/combates_coliseo.csv", import.meta.url));
    expect(existsSync(publicado), "Falta el CSV: ejecuta «pnpm --filter dataset generar».").toBe(true);
    // Se compara con `===` para que un fallo no imprima los 8 MB del archivo.
    const igual = readFileSync(publicado, "utf8") === aCsv(primera.sucias);
    expect(igual, "El CSV publicado está viejo: ejecuta «pnpm --filter dataset generar» y súbelo.").toBe(true);
  });
});
