import { reiniciarTaller } from "@/servidor/admin-fases";
import { conErrores } from "@/servidor/respuestas";

/** Borra modelos, forjas, sparring y torneo, con la opción de conservar los equipos. */
export const POST = conErrores(reiniciarTaller);
