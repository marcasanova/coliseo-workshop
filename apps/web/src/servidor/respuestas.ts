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

/** Dirección IP de quien hace la petición, para el límite de intentos. */
export function direccionDe(peticion: Request): string {
  const reenviada = peticion.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return reenviada || peticion.headers.get("x-real-ip") || "desconocida";
}
