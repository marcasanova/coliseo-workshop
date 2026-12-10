import { cambiarFase } from "@/servidor/admin-fases";
import { conErrores } from "@/servidor/respuestas";

/** Cambia de fase: a la siguiente o a la anterior. */
export const PUT = conErrores(cambiarFase);
