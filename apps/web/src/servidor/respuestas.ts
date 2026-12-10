/** Respuesta JSON de la API. Todas llevan un `mensaje` en castellano. */
export function respuesta(
  estado: number,
  cuerpo: { mensaje: string } & Record<string, unknown>,
  cabeceras?: Record<string, string>,
): Response {
  return Response.json(cuerpo, { status: estado, headers: cabeceras });
}

/**
 * Envuelve un route handler: si algo falla sin estar previsto, responde 500 con un
 * mensaje que se puede enseñar al alumno, y deja el detalle en el registro del servidor.
 */
export function conErrores<Argumentos extends unknown[]>(
  manejador: (...argumentos: Argumentos) => Promise<Response>,
): (...argumentos: Argumentos) => Promise<Response> {
  return async (...argumentos) => {
    try {
      return await manejador(...argumentos);
    } catch (error) {
      console.error(error);
      return respuesta(500, { mensaje: "❌ Algo ha fallado en el servidor. Avisa a los profes." });
    }
  };
}

/**
 * Cuerpo JSON de la petición. Si no es un objeto JSON devuelve uno vacío, y la
 * validación de cada ruta dirá qué campo falta.
 */
export async function cuerpoDe(peticion: Request): Promise<Record<string, unknown>> {
  try {
    const cuerpo: unknown = await peticion.json();
    if (typeof cuerpo === "object" && cuerpo !== null && !Array.isArray(cuerpo)) {
      return cuerpo as Record<string, unknown>;
    }
  } catch {
    // No era un JSON.
  }
  return {};
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Si el valor tiene forma de identificador. Evita preguntar a la base de datos por algo que no lo es. */
export function esUuid(valor: unknown): valor is string {
  return typeof valor === "string" && UUID.test(valor);
}

/** Dirección IP de quien hace la petición, para el límite de intentos. */
export function direccionDe(peticion: Request): string {
  const reenviada = peticion.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return reenviada || peticion.headers.get("x-real-ip") || "desconocida";
}
