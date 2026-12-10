import type { Accion, Azar, Decisor, Gladiador, Probabilidades } from "../src/index";

/**
 * Azar de prueba que devuelve siempre el mismo valor y cuenta las llamadas.
 * Con 0,5 el azar del golpe vale exactamente 1 (ni suma ni resta daño).
 */
export function azarFijo(valor = 0.5): Azar & { llamadas: number } {
  const azar = {
    llamadas: 0,
    siguiente() {
      azar.llamadas++;
      return valor;
    },
    entre(min: number, max: number) {
      return min + (max - min) * azar.siguiente();
    },
    elegir<T>(lista: readonly T[]): T {
      return lista[Math.floor(azar.siguiente() * lista.length)] as T;
    },
    ocurre(p: number) {
      return azar.siguiente() < p;
    },
  };
  return azar;
}

/** Probabilidades con toda la certeza en una acción. */
export function seguro(accion: Accion): Probabilidades {
  return { atacar: 0, fuerte: 0, defender: 0, [accion]: 1 };
}

/** Decisor que quiere hacer siempre la misma acción. */
export function siempre(accion: Accion): Decisor {
  return () => seguro(accion);
}

/** Decisor que sigue una lista de acciones y la repite al acabarla. */
export function guion(acciones: readonly Accion[]): Decisor {
  return (vista) => seguro(acciones[(vista.turno - 1) % acciones.length] ?? "atacar");
}

/** Gladiador de prueba: Espada + Media sin puntos (10 / 10 / 8) que siempre ataca. */
export function gladiador(cambios: Partial<Gladiador> = {}): Gladiador {
  return {
    id: "g",
    nombre: "Gladiador",
    arma: "espada",
    armadura: "media",
    puntos: { fuerza: 0, velocidad: 0, defensa: 0 },
    decisor: siempre("atacar"),
    ...cambios,
  };
}

/** León de prueba con el decisor que se le pase. */
export function leonDePrueba(decisor: Decisor = siempre("atacar")): Gladiador {
  return {
    id: "leon",
    nombre: "León",
    arma: null,
    armadura: null,
    puntos: { fuerza: 0, velocidad: 0, defensa: 0 },
    decisor,
    esLeon: true,
  };
}
