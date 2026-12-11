import { conErrores } from "@/servidor/respuestas";
import { repartirPuntosExtra } from "@/servidor/torneo";

/** Reparte los puntos extra del equipo de la sesión, si se ha clasificado. */
export const PUT = conErrores(repartirPuntosExtra);
