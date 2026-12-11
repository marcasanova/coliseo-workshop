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
    // Con miles de filas, un expect por valor hace el test muy lento (en la CI pasaba de 5 s).
    // Se apuntan los problemas y se comprueba una sola vez al final.
    const acciones = [...ACCIONES];
    const accionesONinguna = [...ACCIONES, "ninguna"];
    const permitidos: [keyof FilaLimpia, readonly unknown[]][] = [
      ["arena", ARENAS],
      ["mi_arma", NOMBRES_ARMAS],
      ["mi_armadura", NOMBRES_ARMADURAS],
      ["rival_arma", [...NOMBRES_ARMAS, "ninguna"]],
      ["rival_armadura", [...NOMBRES_ARMADURAS, "ninguna"]],
      ["rival_ult_1", accionesONinguna],
      ["rival_ult_2", accionesONinguna],
      ["rival_ult_3", accionesONinguna],
      ["mi_ult_1", accionesONinguna],
      ["mi_ult_2", accionesONinguna],
      ["mi_accion", acciones],
      ["accion_rival", acciones],
      ["resultado_combate", ["victoria", "derrota", "empate"]],
      ["rival_es_leon", [0, 1]],
    ];
    const columnas = [...COLUMNAS_CSV].sort().join(",");
    const rangos = Object.entries(RANGOS) as [keyof FilaLimpia, [number, number]][];

    const problemas: string[] = [];
    filas.forEach((f, i) => {
      if (Object.keys(f).sort().join(",") !== columnas) problemas.push(`fila ${i}: columnas distintas`);
      for (const [col, valores] of permitidos) {
        if (!valores.includes(f[col])) problemas.push(`fila ${i}: ${col} = ${f[col]}`);
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(f.fecha) || Number.isNaN(Date.parse(f.fecha))) {
        problemas.push(`fila ${i}: fecha = ${f.fecha}`);
      }
      if (f.gladiador.length === 0) problemas.push(`fila ${i}: gladiador vacío`);
      for (const [col, [min, max]] of rangos) {
        const valor = f[col];
        if (typeof valor !== "number" || valor < min || valor > max) problemas.push(`fila ${i}: ${col} = ${valor}`);
      }
    });
    expect(filas.length).toBeGreaterThan(1000);
    expect(problemas.length, problemas.slice(0, 10).join("\n")).toBe(0);
  });

  it("guarda la personalidad oculta de cada combate (para validar, no para el CSV)", () => {
    for (const c of combates) {
      expect(c.personalidades.a).toBeTruthy();
      expect(c.personalidades.b === null).toBe(c.contraLeon);
    }
    for (const f of filas) expect(f).not.toHaveProperty("personalidad");
  });
});
