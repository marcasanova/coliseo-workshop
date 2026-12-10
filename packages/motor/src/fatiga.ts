import { FATIGA } from "./reglas";
import { ACCIONES, type Accion, type Probabilidades } from "./tipos";

/**
 * Veces seguidas que se acaba de usar una acción.
 * `ultimas` va de la acción más reciente a la más antigua.
 */
export function vecesSeguidas(accion: Accion, ultimas: readonly Accion[]): number {
  let veces = 0;
  while (veces < ultimas.length && ultimas[veces] === accion) {
    veces++;
  }
  return veces;
}

/** Si la fatiga impide usar la acción en este turno. */
export function estaProhibida(accion: Accion, ultimas: readonly Accion[]): boolean {
  const { eficacia, seSostiene } = FATIGA[accion];
  return !seSostiene && vecesSeguidas(accion, ultimas) >= eficacia.length;
}

/** Eficacia de la acción en este turno: 1, 0,8 o 0,6 (0 si está prohibida). */
export function eficaciaPorFatiga(accion: Accion, ultimas: readonly Accion[]): number {
  if (estaProhibida(accion, ultimas)) {
    return 0;
  }
  const { eficacia } = FATIGA[accion];
  const indice = Math.min(vecesSeguidas(accion, ultimas), eficacia.length - 1);
  return eficacia[indice] ?? 0;
}

/** Acciones que se pueden usar en este turno, en el orden de `ACCIONES`. Nunca está vacía. */
export function accionesPermitidas(ultimas: readonly Accion[]): Accion[] {
  return ACCIONES.filter((accion) => !estaProhibida(accion, ultimas));
}

/**
 * La acción que se ejecuta: la más probable de las permitidas.
 * Si la más probable está prohibida por fatiga, la siguiente más probable.
 * Los empates se resuelven por el orden de `ACCIONES`.
 */
export function elegirAccion(probabilidades: Probabilidades, ultimas: readonly Accion[]): Accion {
  let mejor: Accion | undefined;
  let mejorProbabilidad = -Infinity;
  for (const accion of accionesPermitidas(ultimas)) {
    const probabilidad = probabilidades[accion];
    const valor = Number.isFinite(probabilidad) ? probabilidad : -Infinity;
    if (mejor === undefined || valor > mejorProbabilidad) {
      mejor = accion;
      mejorProbabilidad = valor;
    }
  }
  // Atacar nunca está prohibido, así que siempre hay al menos una acción.
  return mejor ?? "atacar";
}
