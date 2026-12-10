import { entrar, salir } from "@/servidor/acceso";
import { conErrores } from "@/servidor/respuestas";

/** Entra con el código de equipo: abre la sesión con una cookie firmada. */
export const POST = conErrores(entrar);

/** Sale: borra la cookie de sesión. */
export const DELETE: (peticion: Request) => Promise<Response> = conErrores(salir);
