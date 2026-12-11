/** El botón único del panel de admin: qué dice, qué manda y qué pregunta antes. Funciones puras. */
import { PUNTOS_EXTRA_POR_RONDA } from "@coliseo/motor";
import { NOMBRE_FASE, type Fase } from "@/servidor/fases";
import type { Siguiente } from "./tipos";

export interface PasoDeAdmin {
  boton: string;
  ruta: string;
  metodo: "POST" | "PUT";
  cuerpo: Record<string, unknown>;
  /** Lo que se pregunta antes de hacerlo; `null` si no hace falta confirmar. */
  pregunta: string | null;
}

const SIN_VUELTA = "A partir de aquí no se puede volver atrás.";
const PUNTOS_EXTRA = `¿Cerrar la ronda y abrir los puntos extra? Los clasificados repartirán ${PUNTOS_EXTRA_POR_RONDA} puntos.`;

const DE_FASE: Record<Fase, { boton: string; pregunta: string }> = {
  preparacion: {
    boton: "Volver a la preparación",
    pregunta: "¿Volver a la preparación?",
  },
  entrenamiento: {
    boton: "Empezar el entrenamiento",
    pregunta: "¿Empezar el entrenamiento? Los equipos podrán enviar modelos, forjar y hacer sparring.",
  },
  mercado_cerrado: {
    boton: "Cerrar el mercado",
    pregunta:
      "¿Cerrar el mercado? Se congelan los gladiadores: los equipos ya no podrán cambiar de modelo ni de forja. " +
      "Al que le falte algo se le asigna por defecto.",
  },
  ronda_1: { boton: "Empezar la Ronda 1", pregunta: `¿Empezar la Ronda 1? ${SIN_VUELTA}` },
  bonus_1: { boton: "Abrir los puntos extra", pregunta: PUNTOS_EXTRA },
  ronda_2: { boton: "Empezar la Ronda 2", pregunta: `¿Empezar la Ronda 2? ${SIN_VUELTA}` },
  bonus_2: { boton: "Abrir los puntos extra", pregunta: PUNTOS_EXTRA },
  final: { boton: "Empezar la Final", pregunta: `¿Empezar la Final? ${SIN_VUELTA}` },
  premios: { boton: "Dar los premios", pregunta: "¿Cerrar la final y dar los premios?" },
};

/**
 * Lo que hace el botón único según lo que la API dice que toca. Las subrondas y los
 * desempates no piden confirmación: llevan su número, así que un doble clic no juega dos.
 */
export function pasoSiguiente(siguiente: Siguiente | undefined): PasoDeAdmin | null {
  if (!siguiente) {
    return null;
  }
  if (siguiente.accion === "subronda") {
    return {
      boton: `Lanzar la subronda ${siguiente.subronda}`,
      ruta: "/api/admin/torneo/subronda",
      metodo: "POST",
      cuerpo: { subronda: siguiente.subronda },
      pregunta: null,
    };
  }
  if (siguiente.accion === "desempate") {
    return {
      boton: `Lanzar el desempate ${siguiente.tanda}`,
      ruta: "/api/admin/torneo/desempate",
      metodo: "POST",
      cuerpo: { tanda: siguiente.tanda },
      pregunta: null,
    };
  }
  return {
    ...DE_FASE[siguiente.fase],
    ruta: "/api/admin/fase",
    metodo: "PUT",
    cuerpo: { fase: siguiente.fase },
  };
}

/** Lo que se pregunta antes de volver a una fase anterior. */
export function preguntaDeVuelta(fase: Fase): string {
  const consecuencia =
    fase === "preparacion"
      ? "Los equipos dejarán de poder enviar modelos, forjar y hacer sparring."
      : "El mercado se vuelve a abrir y los gladiadores dejan de estar congelados.";
  return `¿Volver a «${NOMBRE_FASE[fase]}»? ${consecuencia}`;
}
