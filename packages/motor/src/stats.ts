import { ARMADURAS, ARMAS, LEON } from "./reglas";
import type { Arma, Armadura, Gladiador, Puntos, Stats } from "./tipos";

/**
 * Fuerza, Velocidad efectiva y Defensa de un gladiador: arma + armadura + puntos.
 * `armas` es la tabla de armas: por defecto, la del juego; el dataset usa la suya (REGLAS_DEL_DATASET).
 */
export function statsDe(
  arma: Arma,
  armadura: Armadura,
  puntos: Puntos,
  armas: Readonly<Record<Arma, Stats>> = ARMAS,
): Stats {
  const delArma = armas[arma];
  const deLaArmadura = ARMADURAS[armadura];
  return {
    fuerza: delArma.fuerza + puntos.fuerza,
    velocidad: delArma.velocidad + deLaArmadura.velocidad + puntos.velocidad,
    defensa: delArma.defensa + deLaArmadura.defensa + puntos.defensa,
  };
}

/** Stats de cualquier combatiente. El león tiene los suyos, sin arma ni armadura. */
export function statsDeGladiador(gladiador: Gladiador, armas: Readonly<Record<Arma, Stats>> = ARMAS): Stats {
  if (gladiador.arma === null || gladiador.armadura === null) {
    return { ...LEON.stats };
  }
  return statsDe(gladiador.arma, gladiador.armadura, gladiador.puntos, armas);
}
