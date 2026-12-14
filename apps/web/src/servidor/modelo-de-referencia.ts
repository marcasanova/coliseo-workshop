import type { ModeloJson } from "@coliseo/motor";
import referencia from "./modelo-de-referencia.json";

/**
 * Modelo con el que juega el bot difícil del sparring: el de los profes.
 *
 * Es el boosting más grande que permiten los límites (100 árboles de profundidad 3),
 * entrenado con los datos limpios del taller como en el notebook de solución.
 * Lo genera `notebook/generar_referencia.py`; no se edita a mano.
 *
 * Devuelve una copia cada vez, para que nadie pueda cambiar el modelo del bot.
 */
export function modeloDeReferencia(): ModeloJson {
  return structuredClone(referencia) as ModeloJson;
}
