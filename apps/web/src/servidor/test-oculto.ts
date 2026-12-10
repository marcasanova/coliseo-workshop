import { notaEnTest, type FilaDataset, type ModeloJson } from "@coliseo/motor";
import { leerCsv } from "./csv";
import { rutaDelTestOculto } from "./entorno";
import { db } from "./supabase";

const ALMACEN = "privado";

/** Filas del test oculto, en memoria desde la primera vez que se descargan. */
let filas: FilaDataset[] | undefined;

/** Olvida el test oculto descargado (al subir uno nuevo). */
export function olvidarTestOculto(): void {
  filas = undefined;
}

/** Descarga el test oculto del almacén privado. `null` si todavía no se ha subido. */
async function filasDelTestOculto(): Promise<FilaDataset[] | null> {
  if (filas) {
    return filas;
  }
  const { data, error } = await db().storage.from(ALMACEN).download(rutaDelTestOculto());
  if (error || !data) {
    return null;
  }
  filas = leerCsv(await data.text());
  return filas;
}

/**
 * Acierto del modelo en el test oculto, de 0 a 1.
 * `null` si no hay test oculto o no se puede evaluar: un modelo válido se guarda igualmente.
 */
export async function notaEnTestOculto(modelo: ModeloJson): Promise<number | null> {
  try {
    const test = await filasDelTestOculto();
    if (!test || test.length === 0) {
      return null;
    }
    return notaEnTest(modelo, test).acierto;
  } catch (error) {
    console.error("No se ha podido calcular la nota del test oculto:", error);
    return null;
  }
}
