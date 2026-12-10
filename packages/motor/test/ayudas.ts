import {
  elegirAccion,
  type Accion,
  type Azar,
  type Decisor,
  type Gladiador,
  type LadoVista,
  type Probabilidades,
  type VistaTurno,
} from "../src/index";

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

/** Vista de prueba: dos gladiadores Espada + Media con toda la vida, en el turno 1. */
export function vista(
  cambios: { turno?: number; yo?: Partial<LadoVista>; rival?: Partial<LadoVista> } = {},
): VistaTurno {
  const lado: LadoVista = {
    arma: "espada",
    armadura: "media",
    stats: { fuerza: 10, velocidad: 10, defensa: 8 },
    vidaPct: 100,
    esLeon: false,
    ultimas: [],
  };
  return {
    turno: cambios.turno ?? 1,
    yo: { ...lado, ...cambios.yo },
    rival: { ...lado, ...cambios.rival },
  };
}

/** La acción que quiere hacer un decisor: la de mayor probabilidad. */
export function accionDe(probabilidades: Probabilidades): Accion {
  return elegirAccion(probabilidades, []);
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
