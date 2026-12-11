import { createHmac, timingSafeEqual } from "node:crypto";

/** Quién ha entrado: un equipo o el admin. */
export type Sesion = { tipo: "equipo"; equipoId: string } | { tipo: "admin" };

export const NOMBRE_COOKIE = "coliseo_sesion";

/** La sesión dura lo que dura el taller, con margen: 12 horas. */
export const DURACION_SESION_MS = 12 * 60 * 60 * 1000;

function firma(datos: string, secreto: string): Buffer {
  if (!secreto) {
    throw new Error("Falta SESSION_SECRET para firmar la sesión.");
  }
  return createHmac("sha256", secreto).update(`sesion:${datos}`).digest();
}

/** Valor de la cookie: los datos en base64url, un punto y su firma. */
export function firmarSesion(sesion: Sesion, secreto: string, ahora: number): string {
  const datos = Buffer.from(
    JSON.stringify({ ...sesion, caduca: ahora + DURACION_SESION_MS }),
  ).toString("base64url");
  return `${datos}.${firma(datos, secreto).toString("base64url")}`;
}

/** Devuelve la sesión si la cookie es auténtica y no ha caducado; si no, `null`. */
export function leerSesion(
  valor: string | null | undefined,
  secreto: string,
  ahora: number,
): Sesion | null {
  const esperada = (datos: string) => firma(datos, secreto);
  const partes = (valor ?? "").split(".");
  const [datos, firmaRecibida] = partes;
  if (partes.length !== 2 || !datos || !firmaRecibida) {
    // Se calcula igualmente para comprobar que hay secreto.
    esperada("");
    return null;
  }

  const recibida = Buffer.from(firmaRecibida, "base64url");
  const buena = esperada(datos);
  if (recibida.length !== buena.length || !timingSafeEqual(recibida, buena)) {
    return null;
  }

  try {
    const contenido: unknown = JSON.parse(Buffer.from(datos, "base64url").toString("utf8"));
    if (typeof contenido !== "object" || contenido === null) return null;
    const { tipo, equipoId, caduca } = contenido as Record<string, unknown>;
    if (typeof caduca !== "number" || caduca < ahora) return null;
    if (tipo === "admin") return { tipo: "admin" };
    if (tipo === "equipo" && typeof equipoId === "string" && equipoId) {
      return { tipo: "equipo", equipoId };
    }
    return null;
  } catch {
    return null;
  }
}

function atributos(segura: boolean, maxAge: number): string {
  return `Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${segura ? "; Secure" : ""}`;
}

/** Cabecera `Set-Cookie` para abrir la sesión. `segura` añade `Secure` (en producción, siempre). */
export function cookieDeSesion(valor: string, opciones: { segura: boolean }): string {
  return `${NOMBRE_COOKIE}=${valor}; ${atributos(opciones.segura, DURACION_SESION_MS / 1000)}`;
}

/** Cabecera `Set-Cookie` para cerrar la sesión. */
export function cookieDeCierre(opciones: { segura: boolean }): string {
  return `${NOMBRE_COOKIE}=; ${atributos(opciones.segura, 0)}`;
}

/** Lee la sesión de la cabecera `Cookie` de una petición. */
export function sesionDePeticion(peticion: Request, secreto: string, ahora: number): Sesion | null {
  const cabecera = peticion.headers.get("cookie") ?? "";
  for (const trozo of cabecera.split(";")) {
    const [nombre, ...resto] = trozo.trim().split("=");
    if (nombre === NOMBRE_COOKIE) {
      return leerSesion(resto.join("="), secreto, ahora);
    }
  }
  return null;
}
