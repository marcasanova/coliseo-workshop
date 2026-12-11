import { verBiblioteca } from "@/servidor/biblioteca";
import { conErrores } from "@/servidor/respuestas";

/** Biblioteca de modelos del equipo de la sesión. */
export const GET = conErrores(verBiblioteca);
