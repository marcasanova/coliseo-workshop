/**
 * Genera los archivos del dataset (docs/dataset.md §7).
 *
 *   pnpm --filter dataset generar
 *     → packages/dataset/salida/combates_limpio.csv   el limpio, de referencia (no se publica)
 *     → apps/web/public/datos/combates_coliseo.csv     el sucio, para los alumnos
 *
 *   SEMILLA_SECRETA=… pnpm --filter dataset generar:oculto
 *     → packages/dataset/salida/test_oculto.csv        para evaluar los modelos. NUNCA va al repo.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { crearAzar } from "@coliseo/motor";
import type { Fila } from "../src/columnas";
import { aCsv } from "../src/csv";
import { embrutar } from "../src/embrutar";
import { generarDataset, type InfoCombate } from "../src/generar";

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = resolve(AQUI, "../../..");
const SALIDA = resolve(AQUI, "../salida");
const PUBLICO = resolve(RAIZ, "apps/web/public/datos");

/** Semillas del dataset público. El dataset se publica, así que pueden estar en el repo. */
const SEMILLA_DATASET = 20261216;
const SEMILLA_SUCIEDAD = 1612;

/** docs/dataset.md §3 y §7. (ajustables) */
const DATASET = { combates: 1000, probLeon: 0.1 };
const TEST_OCULTO = { combates: 200, probLeon: 0.1 };

function escribir(ruta: string, filas: readonly Fila[]): void {
  mkdirSync(dirname(ruta), { recursive: true });
  writeFileSync(ruta, aCsv(filas), "utf8");
  console.log(`  ${relative(RAIZ, ruta)}  (${filas.length} filas)`);
}

function mediana(valores: number[]): number {
  const orden = [...valores].sort((x, y) => x - y);
  const medio = Math.floor(orden.length / 2);
  return orden.length % 2 === 1 ? orden[medio]! : (orden[medio - 1]! + orden[medio]!) / 2;
}

function resumir(combates: InfoCombate[]): void {
  const turnos = combates.map((c) => c.turnos);
  const pct = (n: number) => `${((100 * n) / combates.length).toFixed(1)} %`;
  const cuantos = (motivo: InfoCombate["motivo"]) => combates.filter((c) => c.motivo === motivo).length;
  console.log(`  Combates: ${combates.length} (${pct(combates.filter((c) => c.contraLeon).length)} contra el león)`);
  console.log(`  Turnos: mediana ${mediana(turnos)}, mínimo ${Math.min(...turnos)}, máximo ${Math.max(...turnos)}`);
  console.log(`  Final: KO ${pct(cuantos("ko"))}, límite de turnos ${pct(cuantos("limite"))}, doble KO ${pct(cuantos("doble_ko"))}`);
}

function generarPublico(): void {
  console.log("Generando el dataset público…");
  const { filas, combates } = generarDataset({ ...DATASET, semilla: SEMILLA_DATASET });
  resumir(combates);

  const { filas: sucias, informe } = embrutar(filas, crearAzar(SEMILLA_SUCIEDAD));
  console.log(`  Suciedad: ${informe.combatesDuplicados} combates duplicados (${informe.combatesDuplicadosConHacha} ganados con hacha), ${informe.imposibles} filas con valores imposibles`);

  escribir(resolve(SALIDA, "combates_limpio.csv"), filas);
  escribir(resolve(PUBLICO, "combates_coliseo.csv"), sucias);
}

function generarOculto(): void {
  const texto = process.env.SEMILLA_SECRETA;
  const semilla = Number(texto);
  if (texto === undefined || texto === "" || !Number.isInteger(semilla)) {
    throw new Error("Falta SEMILLA_SECRETA: un número entero que no esté en el repo.");
  }
  if (semilla === SEMILLA_DATASET) {
    throw new Error("La semilla secreta no puede ser la del dataset público.");
  }
  console.log("Generando el test oculto…");
  const { filas, combates } = generarDataset({ ...TEST_OCULTO, semilla });
  resumir(combates);
  escribir(resolve(SALIDA, "test_oculto.csv"), filas);
  console.log("  Recuerda: test_oculto.csv nunca se sube al repo. Va al Storage privado de Supabase.");
}

if (process.argv[2] === "oculto") {
  generarOculto();
} else {
  generarPublico();
}
