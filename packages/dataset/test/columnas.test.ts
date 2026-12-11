import { describe, expect, it } from "vitest";
import { ARENAS, COLUMNAS_CSV, RANGOS } from "../src/columnas";

// Copias literales de docs/contratos.md §1. Si alguno de estos tests falla, alguien ha
// cambiado el contrato: se acuerda antes entre Marc y Jordi.
describe("contrato del CSV", () => {
  it("las columnas coinciden con el contrato, en el mismo orden", () => {
    expect(COLUMNAS_CSV).toEqual([
      "id_combate", "turno", "arena", "fecha", "gladiador",
      "mi_arma", "mi_armadura", "mi_fuerza", "mi_velocidad", "mi_defensa", "mi_vida_pct",
      "rival_arma", "rival_armadura", "rival_fuerza", "rival_velocidad", "rival_defensa",
      "rival_vida_pct", "rival_es_leon",
      "rival_ult_1", "rival_ult_2", "rival_ult_3", "mi_ult_1", "mi_ult_2",
      "mi_accion", "accion_rival", "resultado_combate",
    ]);
  });

  it("las arenas son las del contrato", () => {
    expect(ARENAS).toEqual(["Capua", "Pompeya", "Roma", "Cartago"]);
  });

  it("los rangos de las columnas numéricas son los del contrato", () => {
    expect(RANGOS).toEqual({
      turno: [1, 40],
      mi_fuerza: [0, 40],
      mi_velocidad: [0, 40],
      mi_defensa: [0, 40],
      mi_vida_pct: [0, 100],
      rival_fuerza: [0, 40],
      rival_velocidad: [0, 40],
      rival_defensa: [0, 40],
      rival_vida_pct: [0, 100],
    });
  });
});
