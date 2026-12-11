import { guardarForja } from "@/servidor/forja";
import { conErrores } from "@/servidor/respuestas";

/** Guarda la forja del gladiador del equipo de la sesión. */
export const PUT = conErrores(guardarForja);
