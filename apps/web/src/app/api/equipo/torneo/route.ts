import { conErrores } from "@/servidor/respuestas";
import { verTorneoDeEquipo } from "@/servidor/torneo";

/** Cómo va el torneo, visto por el equipo de la sesión. */
export const GET = conErrores(verTorneoDeEquipo);
