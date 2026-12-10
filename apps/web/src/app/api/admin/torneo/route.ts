import { conErrores } from "@/servidor/respuestas";
import { verTorneoDeAdmin } from "@/servidor/torneo";

/** Cómo va el torneo, para el panel de admin. */
export const GET = conErrores(verTorneoDeAdmin);
