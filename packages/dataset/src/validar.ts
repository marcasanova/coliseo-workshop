/**
 * Criterios para dar el dataset por bueno (docs/dataset.md §8) que se miran con los datos,
 * sin entrenar modelos: la trampa (3), el equilibrio (4) y la duración (5).
 * Los criterios 1, 2 y 6 necesitan modelos entrenados con el código de ayuda del notebook.
 */
import type { Fila, FilaLimpia } from "./columnas";

/** Umbrales de docs/dataset.md §8. (ajustables) */
export const CRITERIOS = {
  trampa: { ventajaMinima: 3, ventajaMaxima: 10 },
  equilibrio: { maxVictoriasPct: 65 },
  duracion: { medianaMinima: 25, medianaMaxima: 40 },
};

export interface ResultadoCriterio {
  nombre: string;
  ok: boolean;
  detalle: string;
}

const uno = (x: number) => x.toFixed(1);

/**
 * % de victorias de cada arma contando filas, como la gráfica del notebook
 * (`mi_arma` y `resultado_combate`). Arregla el texto como el alumno: sin espacios y en minúsculas.
 */
export function victoriasPorArma(filas: readonly Fila[]): Record<string, number> {
  const cuentas = new Map<string, { victorias: number; filas: number }>();
  for (const fila of filas) {
    if (typeof fila.mi_arma !== "string") continue;
    const arma = fila.mi_arma.trim().toLowerCase();
    const c = cuentas.get(arma) ?? { victorias: 0, filas: 0 };
    c.filas++;
    if (fila.resultado_combate === "victoria") c.victorias++;
    cuentas.set(arma, c);
  }
  return Object.fromEntries([...cuentas].map(([arma, c]) => [arma, (100 * c.victorias) / c.filas]));
}

/** De más a menos victorias. */
function ordenar(pct: Record<string, number>): [string, number][] {
  return Object.entries(pct).sort((a, b) => b[1] - a[1]);
}

/**
 * Criterio 3. Con los datos sucios (texto ya arreglado), la hacha es la primera arma con
 * 3–10 puntos de ventaja sobre la segunda. Con los limpios, no es ni la primera ni la última.
 */
export function criterioTrampa(limpias: readonly FilaLimpia[], sucias: readonly Fila[]): ResultadoCriterio {
  const { ventajaMinima, ventajaMaxima } = CRITERIOS.trampa;
  const sucio = ordenar(victoriasPorArma(sucias));
  const limpio = ordenar(victoriasPorArma(limpias));

  const hachaSucio = victoriasPorArma(sucias).hacha ?? 0;
  const [mejorOtra, pctMejorOtra] = sucio.find(([arma]) => arma !== "hacha") ?? ["ninguna", 0];
  const ventaja = hachaSucio - pctMejorOtra;
  const posicionLimpio = limpio.findIndex(([arma]) => arma === "hacha") + 1;

  const sucioOk = sucio[0]?.[0] === "hacha" && ventaja >= ventajaMinima && ventaja <= ventajaMaxima;
  const limpioOk = posicionLimpio > 1 && posicionLimpio < limpio.length;

  const signo = ventaja >= 0 ? "+" : "";
  return {
    nombre: "3. La trampa funciona sin ser obvia",
    ok: sucioOk && limpioOk,
    detalle:
      `Sucio: hacha ${uno(hachaSucio)} %, la mejor otra (${mejorOtra}) ${uno(pctMejorOtra)} %: ` +
      `${signo}${uno(ventaja)} puntos (hace falta entre +${ventajaMinima} y +${ventajaMaxima}). ` +
      `Limpio: la hacha es la ${posicionLimpio}.ª de ${limpio.length} (no puede ser ni la primera ni la última).`,
  };
}

/**
 * % de victorias de cada combinación arma + armadura, contando combates (cada gladiador una vez
 * por combate). Sin los combates contra el león, que son otra cosa.
 */
export function victoriasPorCombinacion(
  limpias: readonly FilaLimpia[],
): Record<string, { pct: number; combates: number }> {
  const vistos = new Set<string>();
  const cuentas = new Map<string, { victorias: number; combates: number }>();
  for (const fila of limpias) {
    const gladiador = `${fila.id_combate}|${fila.gladiador}`;
    if (fila.rival_es_leon === 1 || vistos.has(gladiador)) continue;
    vistos.add(gladiador);
    const combinacion = `${fila.mi_arma} + ${fila.mi_armadura}`;
    const c = cuentas.get(combinacion) ?? { victorias: 0, combates: 0 };
    c.combates++;
    if (fila.resultado_combate === "victoria") c.victorias++;
    cuentas.set(combinacion, c);
  }
  return Object.fromEntries(
    [...cuentas].map(([combinacion, c]) => [combinacion, { pct: (100 * c.victorias) / c.combates, combates: c.combates }]),
  );
}

/** Criterio 4. Ninguna combinación arma + armadura gana más del 65 % de sus combates. */
export function criterioEquilibrio(limpias: readonly FilaLimpia[]): ResultadoCriterio {
  const { maxVictoriasPct } = CRITERIOS.equilibrio;
  const [combinacion, { pct, combates }] = Object.entries(victoriasPorCombinacion(limpias)).sort(
    (a, b) => b[1].pct - a[1].pct,
  )[0] ?? ["ninguna", { pct: 0, combates: 0 }];
  return {
    nombre: "4. Equilibrio",
    ok: pct <= maxVictoriasPct,
    detalle: `La que más gana: ${combinacion}, ${uno(pct)} % de ${combates} combates (máximo ${maxVictoriasPct} %).`,
  };
}

export function mediana(valores: readonly number[]): number {
  const orden = [...valores].sort((a, b) => a - b);
  const medio = Math.floor(orden.length / 2);
  if (orden.length === 0) throw new Error("No hay valores para calcular la mediana.");
  return orden.length % 2 === 1 ? orden[medio]! : (orden[medio - 1]! + orden[medio]!) / 2;
}

/** Criterio 5. La mediana de turnos por combate está entre 25 y 40. */
export function criterioDuracion(turnos: readonly number[]): ResultadoCriterio {
  const { medianaMinima, medianaMaxima } = CRITERIOS.duracion;
  const m = mediana(turnos);
  return {
    nombre: "5. Duración",
    ok: m >= medianaMinima && m <= medianaMaxima,
    detalle: `Mediana: ${m} turnos (entre ${medianaMinima} y ${medianaMaxima}); mínimo ${Math.min(...turnos)}, máximo ${Math.max(...turnos)}.`,
  };
}
