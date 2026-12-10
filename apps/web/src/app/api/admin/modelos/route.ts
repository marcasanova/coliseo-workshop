import { listarModelos } from "@/servidor/admin-equipos";
import { conErrores } from "@/servidor/respuestas";

/** Todos los modelos de todos los equipos, con su nota en el test oculto. */
export const GET = conErrores(listarModelos);
