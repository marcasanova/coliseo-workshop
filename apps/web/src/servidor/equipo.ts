import { equipoDeSesion } from "./acceso";
import { modeloActivoIdDe } from "./biblioteca";
import { faseActual } from "./estado";
import { permite } from "./fases";
import { forjaDe } from "./forja";
import { respuesta } from "./respuestas";
import { medallasDe } from "./sparring";

/**
 * `GET /api/equipo`: lo que necesita el panel del equipo. Quién soy, en qué fase
 * estamos, qué se puede hacer ahora y cómo va mi gladiador.
 */
export async function verEquipo(peticion: Request): Promise<Response> {
  const equipo = await equipoDeSesion(peticion);
  if (equipo instanceof Response) {
    return equipo;
  }
  const [fase, forja, modeloActivoId, medallas] = await Promise.all([
    faseActual(),
    forjaDe(equipo.id),
    modeloActivoIdDe(equipo.id),
    medallasDe(equipo.id),
  ]);
  return respuesta(200, {
    equipo: { id: equipo.id, nombre: equipo.nombre },
    fase,
    permisos: {
      enviar_modelo: permite(fase, "enviar_modelo"),
      forja: permite(fase, "forja"),
      sparring: permite(fase, "sparring"),
      bonus: permite(fase, "bonus"),
    },
    forja,
    modeloActivoId,
    medallas,
    mensaje: `✅ Equipo ${equipo.nombre}.`,
  });
}
