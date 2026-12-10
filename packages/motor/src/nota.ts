/**
 * Nota de un modelo en el test oculto: en cuántas filas su acción más probable es
 * la que habría ganado el turno (docs/logica-del-juego.md §5.3).
 */
import { entradasDeFila, type FilaDataset } from "./entradas";
import { predecir, type ModeloJson } from "./evaluador";
import { elegirAccion } from "./fatiga";
import { CONTRA } from "./reglas";
import { ACCIONES } from "./tipos";

export interface NotaEnTest {
  aciertos: number;
  total: number;
  /** Fracción de aciertos, de 0 a 1 (0 si no hay filas). */
  acierto: number;
}

/**
 * Evalúa un modelo ya validado con filas limpias del dataset.
 * La etiqueta de cada fila es `CONTRA[accion_rival]`; aquí no se aplica la fatiga.
 */
export function notaEnTest(modelo: ModeloJson, filas: readonly FilaDataset[]): NotaEnTest {
  let aciertos = 0;
  for (const fila of filas) {
    const accionRival = ACCIONES.find((accion) => accion === fila.accion_rival);
    if (accionRival === undefined) {
      throw new Error("La fila no tiene un valor válido en «accion_rival».");
    }
    const prediccion = elegirAccion(predecir(modelo, entradasDeFila(fila)), []);
    if (prediccion === CONTRA[accionRival]) {
      aciertos++;
    }
  }
  const total = filas.length;
  return { aciertos, total, acierto: total === 0 ? 0 : aciertos / total };
}
