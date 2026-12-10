import type { Azar } from "../src/index";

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
