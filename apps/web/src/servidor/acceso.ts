/**
 * Entrada de los equipos a la web (docs/web.md §3): con el código se abre una sesión
 * en una cookie firmada, y las rutas de equipo sacan de ella de qué equipo se trata.
 */
import { esProduccion, secretoDeSesion } from "./entorno";
import {
  comprobarCodigo,
  equipoPorId,
  MENSAJE_DEMASIADOS_INTENTOS,
  type Equipo,
} from "./equipos";
import { faseActual } from "./estado";
import { permite } from "./fases";
import { direccionDe, respuesta } from "./respuestas";
import { cookieDeCierre, cookieDeSesion, firmarSesion, sesionDePeticion } from "./sesion";

const cierre = () => ({ "Set-Cookie": cookieDeCierre({ segura: esProduccion() }) });

/** `POST /api/sesion`: entra con el código de equipo. */
export async function entrar(peticion: Request): Promise<Response> {
  let codigo: unknown;
  try {
    const cuerpo: unknown = await peticion.json();
    codigo = typeof cuerpo === "object" && cuerpo !== null ? (cuerpo as { codigo?: unknown }).codigo : undefined;
  } catch {
    codigo = undefined;
  }
  if (typeof codigo !== "string" || !codigo.trim()) {
    return respuesta(400, { mensaje: "❌ Escribe el código de tu equipo." });
  }

  const resultado = await comprobarCodigo(codigo, direccionDe(peticion));
  if (!resultado.ok) {
    return resultado.motivo === "bloqueado"
      ? respuesta(429, { mensaje: MENSAJE_DEMASIADOS_INTENTOS })
      : respuesta(401, { mensaje: "❌ Ese código de equipo no existe. Revísalo y vuelve a probar." });
  }

  const { equipo } = resultado;
  const valor = firmarSesion({ tipo: "equipo", equipoId: equipo.id }, secretoDeSesion(), Date.now());
  return respuesta(
    200,
    { equipo: equipo.nombre, mensaje: `✅ Hola, equipo ${equipo.nombre}.` },
    { "Set-Cookie": cookieDeSesion(valor, { segura: esProduccion() }) },
  );
}

/** `DELETE /api/sesion`: sale. */
export async function salir(): Promise<Response> {
  return respuesta(200, { mensaje: "👋 Has salido." }, cierre());
}

/**
 * Equipo de la sesión de la petición. Si no hay sesión de equipo válida, devuelve la
 * respuesta 401. Todas las rutas de equipo empiezan por aquí: el equipo sale siempre
 * de la sesión, nunca del cuerpo ni de la URL.
 */
export async function equipoDeSesion(peticion: Request): Promise<Equipo | Response> {
  const mensaje = "🔒 Entra con el código de tu equipo.";
  const sesion = sesionDePeticion(peticion, secretoDeSesion(), Date.now());
  if (sesion?.tipo !== "equipo") {
    return respuesta(401, { mensaje });
  }
  const equipo = await equipoPorId(sesion.equipoId);
  if (!equipo) {
    // El equipo se ha borrado: su sesión ya no vale.
    return respuesta(401, { mensaje }, cierre());
  }
  return equipo;
}

/** `GET /api/equipo`: quién soy, en qué fase estamos y qué se puede hacer ahora. */
export async function verEquipo(peticion: Request): Promise<Response> {
  const equipo = await equipoDeSesion(peticion);
  if (equipo instanceof Response) {
    return equipo;
  }
  const fase = await faseActual();
  return respuesta(200, {
    equipo: { id: equipo.id, nombre: equipo.nombre },
    fase,
    permisos: {
      enviar_modelo: permite(fase, "enviar_modelo"),
      forja: permite(fase, "forja"),
      sparring: permite(fase, "sparring"),
      bonus: permite(fase, "bonus"),
    },
    mensaje: `✅ Equipo ${equipo.nombre}.`,
  });
}
