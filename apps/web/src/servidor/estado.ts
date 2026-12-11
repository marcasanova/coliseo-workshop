import { esFase, type Fase } from "./fases";
import { db } from "./supabase";

/** Fase en la que está el taller ahora mismo. */
export async function faseActual(): Promise<Fase> {
  const { data, error } = await db().from("torneo_estado").select("fase").eq("id", true).single();
  if (error) throw new Error(error.message);
  if (!esFase(data.fase)) throw new Error(`Fase desconocida en la base de datos: ${data.fase}`);
  return data.fase;
}
