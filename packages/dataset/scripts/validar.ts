/**
 * Comprueba si el dataset público cumple los criterios de docs/dataset.md §8.
 *
 *   pnpm --filter dataset validar
 *
 * Regenera el dataset con las mismas semillas que `generar` (sale idéntico) y termina con
 * error si falla algún criterio. Los criterios 1, 2 y 6 necesitan modelos entrenados con el
 * código de ayuda del notebook: de momento salen como pendientes.
 */
import { generarPublico } from "../src/publico";
import {
  criterioDuracion,
  criterioEquilibrio,
  criterioTrampa,
  victoriasPorArma,
  type ResultadoCriterio,
} from "../src/validar";

const { limpias, sucias, combates } = generarPublico();

console.log("% de victorias por arma (contando filas, como la gráfica del notebook)");
const sucio = victoriasPorArma(sucias);
const limpio = victoriasPorArma(limpias);
console.log("  arma        sucio (texto arreglado)   limpio");
for (const [arma, pct] of Object.entries(sucio).sort((a, b) => b[1] - a[1])) {
  console.log(`  ${arma.padEnd(10)}  ${pct.toFixed(1).padStart(10)} %          ${(limpio[arma] ?? 0).toFixed(1).padStart(5)} %`);
}

const resultados: ResultadoCriterio[] = [
  criterioTrampa(limpias, sucias),
  criterioEquilibrio(limpias),
  criterioDuracion(combates.map((c) => c.turnos)),
];

console.log("\nCriterios");
for (const { nombre, ok, detalle } of resultados) {
  console.log(`  ${ok ? "✅" : "❌"} ${nombre}\n     ${detalle}`);
}
console.log("  ⏳ 1. Aprendible, 2. Limpiar importa y 6. León: necesitan modelos entrenados (código de ayuda del notebook).");

const fallan = resultados.filter((r) => !r.ok).length;
console.log(fallan === 0 ? "\nLos criterios comprobados se cumplen." : `\nFallan ${fallan} criterios.`);
process.exitCode = fallan === 0 ? 0 : 1;
