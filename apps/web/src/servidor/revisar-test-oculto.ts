import { ACCIONES, entradasDeFila } from "@coliseo/motor";
import { leerCsv } from "./csv";

/**
 * Comprueba que un archivo sirve como test oculto antes de subirlo: que tiene filas y que
 * el servidor va a poder poner nota con todas ellas (docs/contratos.md §1, sin suciedad).
 * Lanza un error que dice en qué línea está el problema.
 */
export function revisarTestOculto(texto: string): { filas: number; combates: number } {
  const filas = leerCsv(texto);
  if (filas.length === 0) {
    throw new Error("El archivo no tiene ninguna fila.");
  }

  filas.forEach((fila, i) => {
    try {
      entradasDeFila(fila);
      if (!ACCIONES.some((accion) => accion === fila.accion_rival)) {
        throw new Error("La fila no tiene un valor válido en «accion_rival».");
      }
    } catch (error) {
      const motivo = error instanceof Error ? error.message : String(error);
      // La línea 1 es la cabecera.
      throw new Error(`Línea ${i + 2}: ${motivo} El test oculto tiene que estar limpio: ¿es el CSV público?`);
    }
  });

  return { filas: filas.length, combates: new Set(filas.map((fila) => fila.id_combate)).size };
}
