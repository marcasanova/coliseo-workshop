import { saludarEquipo } from "@/servidor/notebook";
import { conErrores } from "@/servidor/respuestas";

/** Comprueba el código de equipo al empezar el notebook (docs/contratos.md §4). */
export const GET = conErrores(saludarEquipo);
