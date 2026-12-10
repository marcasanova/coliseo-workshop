import { conErrores } from "@/servidor/respuestas";
import { lucharEnSparring } from "@/servidor/sparring";

/** Simula un combate de prueba contra un bot y devuelve el registro para animarlo. */
export const POST = conErrores(lucharEnSparring);
