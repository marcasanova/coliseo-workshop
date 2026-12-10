import { crearEquipoNuevo, listarEquipos } from "@/servidor/admin-equipos";
import { conErrores } from "@/servidor/respuestas";

/** Los equipos y lo que lleva hecho cada uno. */
export const GET = conErrores(listarEquipos);

/** Crea un equipo y devuelve su código, que solo se ve en este momento. */
export const POST = conErrores(crearEquipoNuevo);
