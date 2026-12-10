import { ACCIONES, NOMBRES_ARMADURAS, NOMBRES_ARMAS } from "@coliseo/motor";
import { describe, expect, it } from "vitest";
import { ARENAS, COLUMNAS_CSV, RANGOS, type FilaLimpia } from "../src/columnas";
import { generarDataset } from "../src/generar";

const DATASET = generarDataset({ combates: 300, probLeon: 0.1, semilla: 2026 });
const { filas, combates } = DATASET;

function porCombate(lista: FilaLimpia[]): Map<number, FilaLimpia[]> {
  const grupos = new Map<number, FilaLimpia[]>();
  for (const f of lista) grupos.set(f.id_combate, [...(grupos.get(f.id_combate) ?? []), f]);
  return grupos;
}

describe("generarDataset", () => {
  it("con la misma semilla sale el mismo dataset; con otra, uno distinto", () => {
    const pequeno = (semilla: number) => generarDataset({ combates: 20, probLeon: 0.1, semilla }).filas;
    expect(pequeno(5)).toEqual(pequeno(5));
    expect(pequeno(5)).not.toEqual(pequeno(6));
  });

  it("numera los combates del 1 al N y deja juntas las filas de cada uno, por turno", () => {
    expect(combates.map((c) => c.id)).toEqual(Array.from({ length: 300 }, (_, i) => i + 1));
    const ids = filas.map((f) => f.id_combate);
    expect(ids).toEqual([...ids].sort((x, y) => x - y));
    for (const filasDelCombate of porCombate(filas).values()) {
      const turnos = filasDelCombate.map((f) => f.turno);
      expect(turnos).toEqual([...turnos].sort((x, y) => x - y));
    }
  });

  it("alrededor del 10 % de los combates son contra el león, con una fila por turno", () => {
    const contraLeon = combates.filter((c) => c.contraLeon);
    expect(contraLeon.length / combates.length).toBeGreaterThan(0.05);
    expect(contraLeon.length / combates.length).toBeLessThan(0.15);
    const grupos = porCombate(filas);
    for (const c of combates) {
      const filasDelCombate = grupos.get(c.id) ?? [];
      expect(filasDelCombate).toHaveLength(c.contraLeon ? c.turnos : 2 * c.turnos);
      for (const f of filasDelCombate) expect(f.rival_es_leon).toBe(c.contraLeon ? 1 : 0);
    }
  });

  it("los dos gladiadores de un combate nunca se llaman igual", () => {
    for (const filasDelCombate of porCombate(filas).values()) {
      const turno1 = filasDelCombate.filter((f) => f.turno === 1);
      if (turno1.length === 2) expect(turno1[0]!.gladiador).not.toBe(turno1[1]!.gladiador);
    }
  });

  it("arena y fecha son las mismas en todo el combate", () => {
    for (const filasDelCombate of porCombate(filas).values()) {
      expect(new Set(filasDelCombate.map((f) => `${f.arena} ${f.fecha}`)).size).toBe(1);
    }
  });

  it("todas las filas cumplen el contrato: columnas, valores y rangos de contratos.md §1", () => {
    const acciones = [...ACCIONES];
    const accionesONinguna = [...ACCIONES, "ninguna"];
    for (const f of filas) {
      expect(Object.keys(f).sort()).toEqual([...COLUMNAS_CSV].sort());
      expect(ARENAS).toContain(f.arena);
      expect(f.fecha).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(Number.isNaN(Date.parse(f.fecha))).toBe(false);
      expect(f.gladiador.length).toBeGreaterThan(0);
      expect(NOMBRES_ARMAS).toContain(f.mi_arma);
      expect(NOMBRES_ARMADURAS).toContain(f.mi_armadura);
      expect([...NOMBRES_ARMAS, "ninguna"]).toContain(f.rival_arma);
      expect([...NOMBRES_ARMADURAS, "ninguna"]).toContain(f.rival_armadura);
      for (const col of ["rival_ult_1", "rival_ult_2", "rival_ult_3", "mi_ult_1", "mi_ult_2"] as const) {
        expect(accionesONinguna).toContain(f[col]);
      }
      expect(acciones).toContain(f.mi_accion);
      expect(acciones).toContain(f.accion_rival);
      expect(["victoria", "derrota", "empate"]).toContain(f.resultado_combate);
      for (const [col, [min, max]] of Object.entries(RANGOS) as [keyof FilaLimpia, [number, number]][]) {
        const valor = f[col] as number;
        expect(valor, `${col} = ${valor}`).toBeGreaterThanOrEqual(min);
        expect(valor, `${col} = ${valor}`).toBeLessThanOrEqual(max);
      }
    }
  });

  it("guarda la personalidad oculta de cada combate (para validar, no para el CSV)", () => {
    for (const c of combates) {
      expect(c.personalidades.a).toBeTruthy();
      expect(c.personalidades.b === null).toBe(c.contraLeon);
    }
    for (const f of filas) expect(f).not.toHaveProperty("personalidad");
  });
});
