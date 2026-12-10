/**
 * Forja: el gladiador de un equipo (docs/web.md §2). Nombre, colores y grito son solo
 * apariencia; arma, armadura y puntos deciden sus stats y los valida el motor.
 */
import { statsDe, validarEquipamiento, type Equipamiento, type Stats } from "@coliseo/motor";
import { equipoQuePuede } from "./acceso";
import { cuerpoDe, respuesta } from "./respuestas";
import { db } from "./supabase";

const MAX_LETRAS_NOMBRE = 30;
const MAX_LETRAS_GRITO = 80;
const COLOR = /^#[0-9a-f]{6}$/;

/** Lo que el equipo elige en la forja. */
export interface Forja extends Equipamiento {
  nombre: string;
  color1: string;
  color2: string;
  grito: string;
}

/** La forja con los stats que resultan, para enseñarla. */
export type ForjaConStats = Forja & { stats: Stats };

interface FilaForja {
  nombre_gladiador: string;
  color_1: string;
  color_2: string;
  grito: string;
  arma: Forja["arma"];
  armadura: Forja["armadura"];
  puntos_fuerza: number;
  puntos_velocidad: number;
  puntos_defensa: number;
}

/** Quita los espacios de más de un texto escrito por el alumno. */
function limpiar(texto: string): string {
  return texto.replace(/\s+/g, " ").trim();
}

/** Comprueba lo que llega de la forja. No lanza nunca; el mensaje se puede enseñar al alumno. */
export function validarForja(
  cuerpo: Record<string, unknown>,
): { ok: true; forja: Forja } | { ok: false; mensaje: string } {
  const nombre = typeof cuerpo.nombre === "string" ? limpiar(cuerpo.nombre) : "";
  if (!nombre || nombre.length > MAX_LETRAS_NOMBRE) {
    return {
      ok: false,
      mensaje: `❌ Ponle un nombre a tu gladiador (máximo ${MAX_LETRAS_NOMBRE} caracteres).`,
    };
  }

  const colores = [cuerpo.color1, cuerpo.color2].map((color) =>
    typeof color === "string" ? color.trim().toLowerCase() : "",
  );
  const [color1 = "", color2 = ""] = colores;
  if (!COLOR.test(color1) || !COLOR.test(color2)) {
    return { ok: false, mensaje: "❌ Elige los dos colores de tu gladiador." };
  }

  // El grito de guerra es opcional.
  const sinGrito = cuerpo.grito === undefined || cuerpo.grito === null;
  const grito = typeof cuerpo.grito === "string" ? limpiar(cuerpo.grito) : "";
  if ((!sinGrito && typeof cuerpo.grito !== "string") || grito.length > MAX_LETRAS_GRITO) {
    return {
      ok: false,
      mensaje: `❌ El grito de guerra no puede tener más de ${MAX_LETRAS_GRITO} caracteres.`,
    };
  }

  const resultado = validarEquipamiento(cuerpo);
  if (!resultado.ok) {
    return resultado;
  }
  return { ok: true, forja: { nombre, color1, color2, grito, ...resultado.equipamiento } };
}

function conStats(forja: Forja): ForjaConStats {
  return { ...forja, stats: statsDe(forja.arma, forja.armadura, forja.puntos) };
}

/** La forja guardada de un equipo. `null` si todavía no ha forjado. */
export async function forjaDe(equipoId: string): Promise<ForjaConStats | null> {
  const { data, error } = await db()
    .from("forjas")
    .select(
      "nombre_gladiador, color_1, color_2, grito, arma, armadura, puntos_fuerza, puntos_velocidad, puntos_defensa",
    )
    .eq("equipo_id", equipoId)
    .maybeSingle<FilaForja>();
  if (error) throw new Error(error.message);
  if (!data) {
    return null;
  }
  return conStats({
    nombre: data.nombre_gladiador,
    color1: data.color_1,
    color2: data.color_2,
    grito: data.grito,
    arma: data.arma,
    armadura: data.armadura,
    puntos: {
      fuerza: data.puntos_fuerza,
      velocidad: data.puntos_velocidad,
      defensa: data.puntos_defensa,
    },
  });
}

/** `PUT /api/equipo/forja`: guarda la forja del equipo de la sesión. */
export async function guardarForja(peticion: Request): Promise<Response> {
  const equipo = await equipoQuePuede(peticion, "forja");
  if (equipo instanceof Response) {
    return equipo;
  }

  const resultado = validarForja(await cuerpoDe(peticion));
  if (!resultado.ok) {
    return respuesta(400, { mensaje: resultado.mensaje });
  }
  const { forja } = resultado;

  const fila: FilaForja & { equipo_id: string; actualizado_en: string } = {
    equipo_id: equipo.id,
    nombre_gladiador: forja.nombre,
    color_1: forja.color1,
    color_2: forja.color2,
    grito: forja.grito,
    arma: forja.arma,
    armadura: forja.armadura,
    puntos_fuerza: forja.puntos.fuerza,
    puntos_velocidad: forja.puntos.velocidad,
    puntos_defensa: forja.puntos.defensa,
    actualizado_en: new Date().toISOString(),
  };
  const { error } = await db().from("forjas").upsert(fila, { onConflict: "equipo_id" });
  if (error) throw new Error(error.message);

  return respuesta(200, {
    forja: conStats(forja),
    mensaje: `✅ Forja guardada: «${forja.nombre}» está listo para luchar.`,
  });
}
