/**
 * Guardas de las páginas: quién puede ver cada una. Leen la misma cookie de sesión que la
 * API. Son solo comodidad (mandar a la página de entrada): lo que protege los datos es la
 * API, que comprueba la sesión en cada ruta.
 */
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { secretoDeSesion } from "./entorno";
import { equipoPorId, type Equipo } from "./equipos";
import { leerSesion, NOMBRE_COOKIE, type Sesion } from "./sesion";

export const ENTRADA_DE_EQUIPO = "/";
export const ENTRADA_DE_ADMIN = "/admin/entrar";

/** La sesión de quien pide la página; `null` si no ha entrado. */
export async function sesionDeLaPagina(): Promise<Sesion | null> {
  const valor = (await cookies()).get(NOMBRE_COOKIE)?.value;
  return valor ? leerSesion(valor, secretoDeSesion(), Date.now()) : null;
}

/** El equipo que ha entrado; `null` si no hay sesión de equipo o el equipo ya no existe. */
export async function equipoDeLaPagina(): Promise<Equipo | null> {
  const sesion = await sesionDeLaPagina();
  return sesion?.tipo === "equipo" ? equipoPorId(sesion.equipoId) : null;
}

/** Para las páginas de equipo: si no ha entrado, a la página del código. */
export async function exigirEquipo(): Promise<Equipo> {
  const equipo = await equipoDeLaPagina();
  if (!equipo) {
    redirect(ENTRADA_DE_EQUIPO);
  }
  return equipo;
}

/** Para el panel de admin y la arena: si no ha entrado como admin, a la página de la contraseña. */
export async function exigirAdmin(): Promise<void> {
  const sesion = await sesionDeLaPagina();
  if (sesion?.tipo !== "admin") {
    redirect(ENTRADA_DE_ADMIN);
  }
}
