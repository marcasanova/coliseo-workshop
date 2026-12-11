import { conErrores } from "@/servidor/respuestas";
import { verArena } from "@/servidor/torneo";

/** El torneo con los registros de la última subronda, para animarla en el proyector. */
export const GET = conErrores(verArena);
