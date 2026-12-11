import { entrarAdmin } from "@/servidor/acceso";
import { conErrores } from "@/servidor/respuestas";

/** Entra como admin con la contraseña. Para salir vale `DELETE /api/sesion`. */
export const POST = conErrores(entrarAdmin);
