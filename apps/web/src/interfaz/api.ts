/**
 * Cliente de la API para las páginas. Todas las respuestas de la API son JSON con un
 * `mensaje` en castellano (docs/web.md §3); aquí se convierten en un resultado que no
 * lanza nunca, para que cada página enseñe el mensaje tal cual.
 */

export type Respuesta<Datos> =
  | { ok: true; estado: number; datos: Datos & { mensaje: string } }
  /** `estado` 0 = no se ha podido llegar al servidor. */
  | { ok: false; estado: number; mensaje: string };

export interface OpcionesDePeticion {
  metodo?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  /** Se manda como JSON. */
  cuerpo?: unknown;
}

function esObjetoConMensaje(valor: unknown): valor is { mensaje: string } {
  return (
    typeof valor === "object" &&
    valor !== null &&
    !Array.isArray(valor) &&
    typeof (valor as { mensaje?: unknown }).mensaje === "string"
  );
}

/** Llama a una ruta de la API. La cookie de sesión viaja sola: es el mismo sitio. */
export async function pedir<Datos = Record<string, unknown>>(
  ruta: string,
  opciones: OpcionesDePeticion = {},
): Promise<Respuesta<Datos>> {
  const { metodo = "GET", cuerpo } = opciones;
  const conCuerpo = cuerpo !== undefined;

  let respuesta: Response;
  try {
    respuesta = await fetch(ruta, {
      method: metodo,
      headers: conCuerpo ? { "Content-Type": "application/json" } : {},
      body: conCuerpo ? JSON.stringify(cuerpo) : undefined,
      cache: "no-store",
    });
  } catch {
    return {
      ok: false,
      estado: 0,
      mensaje: "❌ No se ha podido conectar con el servidor. Comprueba la conexión y vuelve a probar.",
    };
  }

  let datos: unknown;
  try {
    datos = await respuesta.json();
  } catch {
    datos = null;
  }
  if (!esObjetoConMensaje(datos)) {
    return {
      ok: false,
      estado: respuesta.status,
      mensaje: `❌ El servidor ha respondido algo inesperado (${respuesta.status}). Avisa a los profes.`,
    };
  }
  if (!respuesta.ok) {
    return { ok: false, estado: respuesta.status, mensaje: datos.mensaje };
  }
  return { ok: true, estado: respuesta.status, datos: datos as Datos & { mensaje: string } };
}
