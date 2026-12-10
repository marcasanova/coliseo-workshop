import { COLUMNAS, type ModeloJson } from "@coliseo/motor";

const columna = (nombre: string): number => {
  const indice = COLUMNAS.indexOf(nombre);
  if (indice < 0) throw new Error(`El modelo de referencia usa una columna que no existe: ${nombre}`);
  return indice;
};

/**
 * Modelo con el que juega el bot difícil del sparring.
 *
 * PROVISIONAL: es un árbol escrito a mano que contrarresta la última acción del rival
 * (y ataca en el primer turno). Se sustituye por el modelo de referencia entrenado con
 * los datos limpios cuando exista el dataset (Fase 7).
 */
export function modeloDeReferencia(): ModeloJson {
  return {
    formato: "coliseo-modelo/1",
    nombre: "referencia-provisional",
    algoritmo: "arbol",
    columnas: [...COLUMNAS],
    clases: ["atacar", "fuerte", "defender"],
    arboles: [
      {
        // 0: ¿la última del rival fue Atacar?   sí → 2 (Defender)
        // 1: ¿fue Fuerte?                        sí → 4 (Atacar)
        // 3: ¿fue Defender?                      sí → 6 (Fuerte) · no → 5 (primer turno: Atacar)
        feature: [
          columna("rival_ult_1_atacar"),
          columna("rival_ult_1_fuerte"),
          -1,
          columna("rival_ult_1_defender"),
          -1,
          -1,
          -1,
        ],
        umbral: [0.5, 0.5, 0, 0.5, 0, 0, 0],
        izq: [1, 3, -1, 5, -1, -1, -1],
        der: [2, 4, -1, 6, -1, -1, -1],
        valor: [
          [0.4, 0.3, 0.3],
          [0.5, 0.4, 0.1],
          [0, 0, 1],
          [0.6, 0.4, 0],
          [1, 0, 0],
          [1, 0, 0],
          [0, 1, 0],
        ],
      },
    ],
    boosting: null,
  };
}
