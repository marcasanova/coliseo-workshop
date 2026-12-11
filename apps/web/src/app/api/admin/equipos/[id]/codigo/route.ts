import { darCodigoNuevo } from "@/servidor/admin-equipos";
import { conErrores } from "@/servidor/respuestas";

/** Da un código nuevo a un equipo que ha perdido el suyo. */
export const POST = conErrores(
  async (peticion: Request, contexto: { params: Promise<{ id: string }> }) => {
    const { id } = await contexto.params;
    return darCodigoNuevo(peticion, id);
  },
);
