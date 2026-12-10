/** Textos y claves de la arena (la pantalla del proyector). Funciones puras. */
import type { RondaDelTorneo } from "./tipos";
import { nombreDeRonda } from "./torneo-textos";

/** El título de la pantalla durante una ronda: «Ronda 1 · Subronda 2 de 3». */
export function tituloDeRonda(ronda: RondaDelTorneo): string {
  const nombre = nombreDeRonda(ronda.ronda);
  if (!ronda.ultimo) {
    return nombre;
  }
  return ronda.ultimo.esDesempate
    ? `${nombre} · Desempate ${ronda.ultimo.subronda}`
    : `${nombre} · Subronda ${ronda.ultimo.subronda} de ${ronda.totalSubrondas}`;
}

/**
 * Identifica la tanda de combates que hay que enseñar (una subronda o un desempate de una
 * ronda). Cuando cambia, la arena sabe que ha llegado una tanda nueva y la anima desde el
 * principio. `null` si todavía no se ha jugado nada.
 */
export function claveDeCombates(ronda: RondaDelTorneo | null): string | null {
  if (!ronda?.ultimo) {
    return null;
  }
  return `${ronda.ronda}-${ronda.ultimo.esDesempate ? "desempate" : "subronda"}-${ronda.ultimo.subronda}`;
}
