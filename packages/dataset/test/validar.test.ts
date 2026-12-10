import type { Arma } from "@coliseo/motor";
import { describe, expect, it } from "vitest";
import type { Fila, FilaLimpia, Resultado } from "../src/columnas";
import {
  criterioDuracion,
  criterioEquilibrio,
  criterioTrampa,
  mediana,
  victoriasPorArma,
  victoriasPorCombinacion,
} from "../src/validar";

const BASE: FilaLimpia = {
  id_combate: 1, turno: 1, arena: "Roma", fecha: "2025-01-01", gladiador: "Verus",
  mi_arma: "espada", mi_armadura: "media", mi_fuerza: 10, mi_velocidad: 10, mi_defensa: 8, mi_vida_pct: 100,
  rival_arma: "lanza", rival_armadura: "ligera", rival_fuerza: 7, rival_velocidad: 18, rival_defensa: 3,
  rival_vida_pct: 100, rival_es_leon: 0,
  rival_ult_1: "ninguna", rival_ult_2: "ninguna", rival_ult_3: "ninguna", mi_ult_1: "ninguna", mi_ult_2: "ninguna",
  mi_accion: "atacar", accion_rival: "atacar", resultado_combate: "victoria",
};

/** `victorias` filas ganadas y el resto, hasta 100, perdidas: el % de victorias es `victorias`. */
function filasConArma(arma: Arma, victorias: number): FilaLimpia[] {
  return Array.from({ length: 100 }, (_, i) => ({
    ...BASE,
    mi_arma: arma,
    resultado_combate: (i < victorias ? "victoria" : "derrota") as Resultado,
  }));
}

/** Datos con estos % de victorias por arma. */
function conPorcentajes(pct: Record<Arma, number>): FilaLimpia[] {
  return (Object.entries(pct) as [Arma, number][]).flatMap(([arma, v]) => filasConArma(arma, v));
}

describe("victoriasPorArma (como la gráfica del notebook: cuenta filas)", () => {
  it("calcula el % de filas con victoria de cada arma; el empate no es victoria", () => {
    const filas: FilaLimpia[] = [
      { ...BASE, mi_arma: "hacha", resultado_combate: "victoria" },
      { ...BASE, mi_arma: "hacha", resultado_combate: "victoria" },
      { ...BASE, mi_arma: "hacha", resultado_combate: "derrota" },
      { ...BASE, mi_arma: "hacha", resultado_combate: "empate" },
      { ...BASE, mi_arma: "lanza", resultado_combate: "derrota" },
    ];
    expect(victoriasPorArma(filas)).toEqual({ hacha: 50, lanza: 0 });
  });

  it("arregla el texto como el alumno (espacios y mayúsculas) y no cuenta las celdas vacías", () => {
    const filas: Fila[] = [
      { ...BASE, mi_arma: " Hacha", resultado_combate: "victoria" },
      { ...BASE, mi_arma: "HACHA ", resultado_combate: "derrota" },
      { ...BASE, mi_arma: null, resultado_combate: "victoria" },
    ];
    expect(victoriasPorArma(filas)).toEqual({ hacha: 50 });
  });
});

describe("criterio 3: la trampa funciona sin ser obvia", () => {
  const LIMPIO_BIEN = conPorcentajes({ lanza: 50, hacha: 45, espada: 40, tridente: 35 });

  it("pasa si en sucio la hacha es la primera por 3–10 puntos y en limpio no es ni la primera ni la última", () => {
    const sucio = conPorcentajes({ hacha: 56, lanza: 50, espada: 40, tridente: 35 });
    const r = criterioTrampa(LIMPIO_BIEN, sucio);
    expect(r.ok).toBe(true);
    expect(r.detalle).toContain("+6.0");
  });

  it("los límites cuentan como buenos: +3 y +10 puntos", () => {
    expect(criterioTrampa(LIMPIO_BIEN, conPorcentajes({ hacha: 53, lanza: 50, espada: 40, tridente: 35 })).ok).toBe(true);
    expect(criterioTrampa(LIMPIO_BIEN, conPorcentajes({ hacha: 60, lanza: 50, espada: 40, tridente: 35 })).ok).toBe(true);
  });

  it("falla si en sucio la hacha no es la primera", () => {
    const r = criterioTrampa(LIMPIO_BIEN, conPorcentajes({ lanza: 50, hacha: 48, espada: 40, tridente: 35 }));
    expect(r.ok).toBe(false);
  });

  it("falla si la ventaja es demasiado pequeña (< 3) o demasiado obvia (> 10)", () => {
    expect(criterioTrampa(LIMPIO_BIEN, conPorcentajes({ hacha: 52, lanza: 50, espada: 40, tridente: 35 })).ok).toBe(false);
    expect(criterioTrampa(LIMPIO_BIEN, conPorcentajes({ hacha: 61, lanza: 50, espada: 40, tridente: 35 })).ok).toBe(false);
  });

  it("falla si con datos limpios la hacha es la primera o la última", () => {
    const sucio = conPorcentajes({ hacha: 56, lanza: 50, espada: 40, tridente: 35 });
    expect(criterioTrampa(conPorcentajes({ hacha: 55, lanza: 50, espada: 40, tridente: 35 }), sucio).ok).toBe(false);
    expect(criterioTrampa(conPorcentajes({ lanza: 50, espada: 45, tridente: 40, hacha: 35 }), sucio).ok).toBe(false);
  });
});

describe("criterio 4: ninguna combinación arma + armadura gana más del 65 %", () => {
  /** Un combate entre dos gladiadores, con varias filas de cada uno. */
  function combate(id: number, ganador: [Arma, "ligera" | "media" | "pesada"], perdedor: [Arma, "ligera" | "media" | "pesada"], leon = false): FilaLimpia[] {
    const filas: FilaLimpia[] = [];
    for (let turno = 1; turno <= 5; turno++) {
      filas.push({ ...BASE, id_combate: id, turno, gladiador: "G", mi_arma: ganador[0], mi_armadura: ganador[1], resultado_combate: "victoria", rival_es_leon: leon ? 1 : 0 });
      if (!leon) filas.push({ ...BASE, id_combate: id, turno, gladiador: "P", mi_arma: perdedor[0], mi_armadura: perdedor[1], resultado_combate: "derrota" });
    }
    return filas;
  }

  it("cuenta combates, no filas, y no cuenta los combates contra el león", () => {
    const filas = [
      ...combate(1, ["lanza", "ligera"], ["hacha", "pesada"]),
      ...combate(2, ["hacha", "pesada"], ["lanza", "ligera"]),
      ...combate(3, ["hacha", "pesada"], ["lanza", "ligera"], true), // contra el león: no cuenta
    ];
    expect(victoriasPorCombinacion(filas)).toEqual({
      "lanza + ligera": { pct: 50, combates: 2 },
      "hacha + pesada": { pct: 50, combates: 2 },
    });
  });

  it("pasa con el 65 % justo y falla por encima, diciendo qué combinación es", () => {
    const conVictorias = (n: number) =>
      Array.from({ length: 20 }, (_, i) =>
        i < n ? combate(i + 1, ["lanza", "ligera"], ["espada", "media"]) : combate(i + 1, ["espada", "media"], ["lanza", "ligera"]),
      ).flat();
    expect(criterioEquilibrio(conVictorias(13)).ok).toBe(true); // 13 de 20 = 65 %
    const r = criterioEquilibrio(conVictorias(14)); // 70 %
    expect(r.ok).toBe(false);
    expect(r.detalle).toContain("lanza + ligera");
    expect(r.detalle).toContain("70.0");
  });
});

describe("criterio 5: la mediana de turnos está entre 25 y 40", () => {
  it("calcula la mediana con un número par o impar de combates", () => {
    expect(mediana([30, 10, 20])).toBe(20);
    expect(mediana([40, 10, 20, 30])).toBe(25);
  });

  it("25 y 40 cuentan como buenos; 24,5 y 41 no", () => {
    expect(criterioDuracion([25, 25, 25]).ok).toBe(true);
    expect(criterioDuracion([40, 40, 40]).ok).toBe(true);
    expect(criterioDuracion([24, 25]).ok).toBe(false);
    expect(criterioDuracion([41, 41, 41]).ok).toBe(false);
  });
});
