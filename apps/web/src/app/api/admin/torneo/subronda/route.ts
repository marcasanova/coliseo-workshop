import { conErrores } from "@/servidor/respuestas";
import { lanzarSubronda } from "@/servidor/torneo";

/** Lanza la siguiente subronda: sortea, simula todos los combates y los guarda. */
export const POST = conErrores(lanzarSubronda);
