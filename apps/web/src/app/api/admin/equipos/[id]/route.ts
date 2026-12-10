import { borrarEquipo } from "@/servidor/admin-equipos";
import { conErrores } from "@/servidor/respuestas";

/** Borra un equipo con todo lo suyo. */
export const DELETE = conErrores(
  async (peticion: Request, contexto: { params: Promise<{ id: string }> }) => {
    const { id } = await contexto.params;
    return borrarEquipo(peticion, id);
  },
);
