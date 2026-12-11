/**
 * El dataset público, en un solo sitio: `generar` lo escribe y `validar` lo comprueba,
 * así que los dos miran exactamente el mismo.
 */
import { crearAzar } from "@coliseo/motor";
import { embrutar } from "./embrutar";
import { generarDataset } from "./generar";

/** Semillas del dataset público. El dataset se publica, así que pueden estar en el repo. */
export const SEMILLA_DATASET = 20261216;
export const SEMILLA_SUCIEDAD = 1612;

/** docs/dataset.md §3 y §7. (ajustables) */
export const DATASET = { combates: 1000, probLeon: 0.1 };
export const TEST_OCULTO = { combates: 200, probLeon: 0.1 };

/** Genera el dataset público: las filas limpias, las sucias y lo que pasó en cada combate. */
export function generarPublico() {
  const { filas: limpias, combates } = generarDataset({ ...DATASET, semilla: SEMILLA_DATASET });
  const { filas: sucias, informe } = embrutar(limpias, crearAzar(SEMILLA_SUCIEDAD));
  return { limpias, sucias, combates, informe };
}
