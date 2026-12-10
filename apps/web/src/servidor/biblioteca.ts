/**
 * Biblioteca de modelos de un equipo y modelo activo (docs/web.md §3).
 * Todo se filtra por el equipo de la sesión: el modelo de otro equipo «no existe» (404).
 */
import { NOMBRE_ALGORITMO, type Algoritmo, type ModeloJson } from "@coliseo/motor";
import { equipoDeSesion, equipoQuePuede } from "./acceso";
import { cuerpoDe, esUuid, respuesta } from "./respuestas";
import { db } from "./supabase";

const MAX_LETRAS_NOMBRE = 60;

/** Respuesta cuando el modelo pedido no existe o es de otro equipo: desde fuera no se distinguen. */
export function respuestaModeloAjeno(): Response {
  return respuesta(404, { mensaje: "❌ Ese modelo no está en tu biblioteca." });
}
const noEsTuyo = respuestaModeloAjeno;

export interface ModeloDeBiblioteca {
  id: string;
  numero: number;
  nombre: string;
}

/** Identificador del modelo con el que lucha el gladiador del equipo, si ha enviado alguno. */
export async function modeloActivoIdDe(equipoId: string): Promise<string | null> {
  const { data, error } = await db()
    .from("equipos")
    .select("modelo_activo_id")
    .eq("id", equipoId)
    .maybeSingle<{ modelo_activo_id: string | null }>();
  if (error) throw new Error(error.message);
  return data?.modelo_activo_id ?? null;
}

/** Un modelo de la biblioteca del equipo. `null` si no existe o es de otro equipo. */
export async function modeloDelEquipo(
  equipoId: string,
  modeloId: unknown,
): Promise<ModeloDeBiblioteca | null> {
  if (!esUuid(modeloId)) {
    return null;
  }
  const { data, error } = await db()
    .from("modelos")
    .select("id, numero, nombre")
    .eq("equipo_id", equipoId)
    .eq("id", modeloId)
    .maybeSingle<ModeloDeBiblioteca>();
  if (error) throw new Error(error.message);
  return data;
}

/** Como `modeloDelEquipo`, con el JSON del modelo para ponerlo a luchar. */
export async function modeloParaLuchar(
  equipoId: string,
  modeloId: unknown,
): Promise<(ModeloDeBiblioteca & { json: ModeloJson }) | null> {
  if (!esUuid(modeloId)) {
    return null;
  }
  const { data, error } = await db()
    .from("modelos")
    .select("id, numero, nombre, json")
    .eq("equipo_id", equipoId)
    .eq("id", modeloId)
    .maybeSingle<ModeloDeBiblioteca & { json: ModeloJson }>();
  if (error) throw new Error(error.message);
  return data;
}

/** `GET /api/equipo/modelos`: la biblioteca, del modelo más reciente al más antiguo. */
export async function verBiblioteca(peticion: Request): Promise<Response> {
  const equipo = await equipoDeSesion(peticion);
  if (equipo instanceof Response) {
    return equipo;
  }

  // El JSON de cada modelo no se pide: puede pesar 2 MB y la biblioteca no lo necesita.
  const { data, error } = await db()
    .from("modelos")
    .select("id, numero, nombre, algoritmo, acierto_notebook, nota_test_oculto, creado_en")
    .eq("equipo_id", equipo.id)
    .order("numero", { ascending: false })
    .overrideTypes<
      {
        id: string;
        numero: number;
        nombre: string;
        algoritmo: Algoritmo;
        acierto_notebook: number | null;
        nota_test_oculto: number | null;
        creado_en: string;
      }[]
    >();
  if (error) throw new Error(error.message);

  const modeloActivoId = await modeloActivoIdDe(equipo.id);
  const modelos = data.map((modelo) => ({
    id: modelo.id,
    numero: modelo.numero,
    nombre: modelo.nombre,
    algoritmo: modelo.algoritmo,
    nombreAlgoritmo: NOMBRE_ALGORITMO[modelo.algoritmo],
    aciertoNotebook: modelo.acierto_notebook,
    notaTestOculto: modelo.nota_test_oculto,
    creadoEn: modelo.creado_en,
    activo: modelo.id === modeloActivoId,
  }));

  const cuantos =
    modelos.length === 0
      ? "📚 Todavía no has enviado ningún modelo."
      : modelos.length === 1
        ? "📚 Tienes 1 modelo en la biblioteca."
        : `📚 Tienes ${modelos.length} modelos en la biblioteca.`;
  return respuesta(200, { modelos, modeloActivoId, mensaje: cuantos });
}

/** `PATCH /api/equipo/modelos/:id`: cambia el nombre de un modelo. */
export async function renombrarModelo(peticion: Request, modeloId: string): Promise<Response> {
  const equipo = await equipoQuePuede(peticion, "forja");
  if (equipo instanceof Response) {
    return equipo;
  }

  const { nombre } = await cuerpoDe(peticion);
  const limpio = typeof nombre === "string" ? nombre.replace(/\s+/g, " ").trim() : "";
  if (!limpio) {
    return respuesta(400, { mensaje: "❌ Escribe un nombre para el modelo." });
  }
  if (limpio.length > MAX_LETRAS_NOMBRE) {
    return respuesta(400, {
      mensaje: `❌ El nombre no puede tener más de ${MAX_LETRAS_NOMBRE} caracteres.`,
    });
  }
  if (!esUuid(modeloId)) {
    return noEsTuyo();
  }

  const { data, error } = await db()
    .from("modelos")
    .update({ nombre: limpio })
    .eq("equipo_id", equipo.id)
    .eq("id", modeloId)
    .select("id, numero, nombre")
    .maybeSingle<ModeloDeBiblioteca>();
  if (error) throw new Error(error.message);
  if (!data) {
    return noEsTuyo();
  }
  return respuesta(200, {
    modelo: data,
    mensaje: `✅ El modelo #${data.numero} ahora se llama «${data.nombre}».`,
  });
}

/** `PUT /api/equipo/modelo-activo`: elige con qué modelo lucha el gladiador. */
export async function elegirModeloActivo(peticion: Request): Promise<Response> {
  const equipo = await equipoQuePuede(peticion, "forja");
  if (equipo instanceof Response) {
    return equipo;
  }

  const { modeloId } = await cuerpoDe(peticion);
  if (typeof modeloId !== "string") {
    return respuesta(400, { mensaje: "❌ Elige un modelo de tu biblioteca." });
  }
  const modelo = await modeloDelEquipo(equipo.id, modeloId);
  if (!modelo) {
    return noEsTuyo();
  }

  const { error } = await db().from("equipos").update({ modelo_activo_id: modelo.id }).eq("id", equipo.id);
  if (error) throw new Error(error.message);
  return respuesta(200, {
    modeloActivoId: modelo.id,
    mensaje: `✅ Tu gladiador luchará con el modelo #${modelo.numero} «${modelo.nombre}».`,
  });
}
