import { recalcularNotas } from "@/servidor/admin-equipos";
import { conErrores } from "@/servidor/respuestas";

/** Vuelve a descargar el test oculto y pone nota a todos los modelos. */
export const POST = conErrores(recalcularNotas);
