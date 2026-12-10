import { conErrores } from "@/servidor/respuestas";
import { lanzarDesempate } from "@/servidor/torneo";

/** Lanza los desempates pendientes, a media vida. */
export const POST = conErrores(lanzarDesempate);
