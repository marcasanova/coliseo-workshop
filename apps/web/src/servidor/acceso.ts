/**
 * Entrada de los equipos a la web (docs/web.md §3): con el código se abre una sesión
 * en una cookie firmada, y las rutas de equipo sacan de ella de qué equipo se trata.
 */
import { verificarContrasena } from "./admin";
import { esProduccion, secretoDeSesion } from "./entorno";
import {
  comprobarCodigo,
  equipoPorId,
  MENSAJE_DEMASIADOS_INTENTOS,
  type Equipo,
} from "./equipos";
import { faseActual } from "./estado";
import { permite, type Accion, type Fase } from "./fases";
import { crearLimiteDeIntentos } from "./limite-intentos";
import { cuerpoDe, direccionDe, respuesta } from "./respuestas";
import { cookieDeCierre, cookieDeSesion, firmarSesion, sesionDePeticion } from "./sesion";

const cierre = () => ({ "Set-Cookie": cookieDeCierre({ segura: esProduccion() }) });

/** `POST /api/sesion`: entra con el código de equipo. */
export async function entrar(peticion: Request): Promise<Response> {
  const { codigo } = await cuerpoDe(peticion);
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

/**
 * Contraseñas de admin incorrectas por dirección IP. Más estricto que el de los códigos:
 * aquí solo entran los profes.
 */
const limiteDeAdmin = crearLimiteDeIntentos({ maximo: 10, ventanaMs: 5 * 60 * 1000 });

/** `POST /api/admin/sesion`: entra con la contraseña de admin. */
export async function entrarAdmin(peticion: Request): Promise<Response> {
  const { contrasena } = await cuerpoDe(peticion);
  if (typeof contrasena !== "string" || !contrasena) {
    return respuesta(400, { mensaje: "❌ Escribe la contraseña de admin." });
  }

  const direccion = direccionDe(peticion);
  const ahora = Date.now();
  if (limiteDeAdmin.bloqueado(direccion, ahora)) {
    return respuesta(429, {
      mensaje: "⏳ Demasiados intentos. Espera unos minutos y vuelve a probar.",
    });
  }
  if (!process.env.ADMIN_PASSWORD_HASH) {
    console.error("Falta ADMIN_PASSWORD_HASH: nadie puede entrar como admin. Mira apps/web/.env.example.");
  }
  if (!verificarContrasena(contrasena, process.env.ADMIN_PASSWORD_HASH)) {
    limiteDeAdmin.apuntarFallo(direccion, ahora);
    return respuesta(401, { mensaje: "❌ Contraseña incorrecta." });
  }

  const valor = firmarSesion({ tipo: "admin" }, secretoDeSesion(), ahora);
  return respuesta(
    200,
    { mensaje: "✅ Hola, admin." },
    { "Set-Cookie": cookieDeSesion(valor, { segura: esProduccion() }) },
  );
}

/**
 * Comprueba que la petición trae una sesión de admin. Si no, devuelve la respuesta 401.
 * Todas las rutas de admin y la de la arena empiezan por aquí.
 */
export function sinSesionDeAdmin(peticion: Request): Response | null {
  const sesion = sesionDePeticion(peticion, secretoDeSesion(), Date.now());
  return sesion?.tipo === "admin"
    ? null
    : respuesta(401, { mensaje: "🔒 Entra con la contraseña de admin." });
}

/** Por qué no se puede hacer algo en esta fase, dicho para el alumno. */
function mensajeDeBloqueo(fase: Fase, accion: Accion): string {
  if (fase === "preparacion") {
    return "⛔ Todavía no se puede: espera a que empiece el entrenamiento.";
  }
  if (accion === "sparring") {
    return "⛔ El mercado está cerrado: ya no hay sparring.";
  }
  if (accion === "bonus") {
    return "⛔ Ahora no se pueden repartir puntos extra.";
  }
  return "⛔ El mercado está cerrado: ya no se puede cambiar el gladiador.";
}

/**
 * Como `equipoDeSesion`, y además comprueba que la fase del taller permite la acción:
 * si no, devuelve la respuesta 403.
 */
export async function equipoQuePuede(peticion: Request, accion: Accion): Promise<Equipo | Response> {
  const equipo = await equipoDeSesion(peticion);
  if (equipo instanceof Response) {
    return equipo;
  }
  const fase = await faseActual();
  if (!permite(fase, accion)) {
    return respuesta(403, { mensaje: mensajeDeBloqueo(fase, accion) });
  }
  return equipo;
}
