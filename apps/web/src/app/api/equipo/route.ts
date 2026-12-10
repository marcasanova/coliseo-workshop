import { verEquipo } from "@/servidor/equipo";
import { conErrores } from "@/servidor/respuestas";

/** Estado del equipo de la sesión y de la fase del taller. */
export const GET = conErrores(verEquipo);
