import { renombrarModelo } from "@/servidor/biblioteca";
import { conErrores } from "@/servidor/respuestas";

/** Cambia el nombre de un modelo de la biblioteca del equipo de la sesión. */
export const PATCH = conErrores(
  async (peticion: Request, contexto: { params: Promise<{ id: string }> }) => {
    const { id } = await contexto.params;
    return renombrarModelo(peticion, id);
  },
);
