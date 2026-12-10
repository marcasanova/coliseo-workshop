import { elegirModeloActivo } from "@/servidor/biblioteca";
import { conErrores } from "@/servidor/respuestas";

/** Elige con qué modelo de la biblioteca lucha el gladiador. */
export const PUT = conErrores(elegirModeloActivo);
