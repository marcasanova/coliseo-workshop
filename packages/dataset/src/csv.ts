// Convierte filas en texto CSV (UTF-8, separador «,», decimales con «.»), según contratos.md §1.

import { COLUMNAS_CSV, type Fila } from "./columnas";

function celda(valor: Fila[keyof Fila]): string {
  if (valor === null) return "";
  const texto = String(valor);
  // Solo se entrecomilla si hace falta. Los espacios del texto sucio se conservan tal cual.
  return /[",\n\r]/.test(texto) ? `"${texto.replaceAll('"', '""')}"` : texto;
}

export function aCsv(filas: readonly Fila[]): string {
  const lineas = [COLUMNAS_CSV.join(","), ...filas.map((f) => COLUMNAS_CSV.map((c) => celda(f[c])).join(","))];
  return `${lineas.join("\n")}\n`;
}
