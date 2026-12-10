import { describe, expect, it } from "vitest";
import { COLUMNAS_CSV } from "../src/columnas";

describe("columnas del CSV", () => {
  it("coinciden con docs/contratos.md §1, en el mismo orden", () => {
    // Copia literal del contrato. Si este test falla, alguien ha cambiado el contrato.
    expect(COLUMNAS_CSV).toEqual([
      "id_combate", "turno", "arena", "fecha", "gladiador",
      "mi_arma", "mi_armadura", "mi_fuerza", "mi_velocidad", "mi_defensa", "mi_vida_pct",
      "rival_arma", "rival_armadura", "rival_fuerza", "rival_velocidad", "rival_defensa",
      "rival_vida_pct", "rival_es_leon",
      "rival_ult_1", "rival_ult_2", "rival_ult_3", "mi_ult_1", "mi_ult_2",
      "mi_accion", "accion_rival", "resultado_combate",
    ]);
  });
});
