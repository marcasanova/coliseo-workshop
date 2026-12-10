import { recibirModelo } from "@/servidor/notebook";
import { conErrores } from "@/servidor/respuestas";

/** Recibe un modelo del notebook y lo guarda en la biblioteca del equipo (docs/contratos.md §4). */
export const POST = conErrores(recibirModelo);
