/**
 * Generador de números pseudoaleatorios con semilla (mulberry32).
 *
 * Es la única fuente de azar del motor: con la misma semilla y las mismas
 * llamadas en el mismo orden, la secuencia es idéntica en el navegador y en Node.
 * El orden en que el combate consume el azar está documentado en combate.ts.
 */
export interface Azar {
  /** Número en [0, 1). */
  siguiente(): number;
  /** Número en [min, max). */
  entre(min: number, max: number): number;
  /** Un elemento de la lista, todos con la misma probabilidad. */
  elegir<T>(lista: readonly T[]): T;
  /** `true` con probabilidad `p`. */
  ocurre(p: number): boolean;
}

export function crearAzar(semilla: number): Azar {
  // La semilla se reduce a un entero de 32 bits sin signo.
  let estado = Math.trunc(semilla) >>> 0;

  function siguiente(): number {
    estado = (estado + 0x6d2b79f5) >>> 0;
    let t = estado;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  return {
    siguiente,
    entre: (min, max) => min + (max - min) * siguiente(),
    elegir: (lista) => {
      if (lista.length === 0) {
        throw new Error("No se puede elegir de una lista vacía.");
      }
      return lista[Math.floor(siguiente() * lista.length)] as (typeof lista)[number];
    },
    ocurre: (p) => siguiente() < p,
  };
}
