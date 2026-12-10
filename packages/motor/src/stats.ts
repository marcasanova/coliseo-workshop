import { ARMADURAS, ARMAS, LEON } from "./reglas";
import type { Arma, Armadura, Gladiador, Puntos, Stats } from "./tipos";

/** Fuerza, Velocidad efectiva y Defensa de un gladiador: arma + armadura + puntos. */
export function statsDe(arma: Arma, armadura: Armadura, puntos: Puntos): Stats {
  const delArma = ARMAS[arma];
  const deLaArmadura = ARMADURAS[armadura];
  return {
    fuerza: delArma.fuerza + puntos.fuerza,
    velocidad: delArma.velocidad + deLaArmadura.velocidad + puntos.velocidad,
    defensa: delArma.defensa + deLaArmadura.defensa + puntos.defensa,
  };
}

/** Stats de cualquier combatiente. El león tiene los suyos, sin arma ni armadura. */
export function statsDeGladiador(gladiador: Gladiador): Stats {
  if (gladiador.arma === null || gladiador.armadura === null) {
    return { ...LEON.stats };
  }
  return statsDe(gladiador.arma, gladiador.armadura, gladiador.puntos);
}
