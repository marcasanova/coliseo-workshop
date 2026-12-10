import { PUNTOS_LIBRES } from "./reglas";
import { NOMBRES_ARMADURAS, NOMBRES_ARMAS, type Arma, type Armadura, type Puntos } from "./tipos";

/** Lo que un equipo elige en la forja y decide los stats de su gladiador. */
export interface Equipamiento {
  arma: Arma;
  armadura: Armadura;
  puntos: Puntos;
}

export type ResultadoEquipamiento =
  | { ok: true; equipamiento: Equipamiento }
  | { ok: false; mensaje: string };

/** «espada, lanza, hacha o tridente» */
function enumerar(nombres: readonly string[]): string {
  return `${nombres.slice(0, -1).join(", ")} o ${nombres[nombres.length - 1]}`;
}

function esEnteroNoNegativo(valor: unknown): valor is number {
  return typeof valor === "number" && Number.isInteger(valor) && valor >= 0;
}

/**
 * Comprueba un reparto de puntos que llega de fuera: tres enteros de 0 en adelante que
 * suman exactamente `total`. Sirve para la forja y para los puntos extra entre rondas.
 */
export function validarPuntos(
  entrada: unknown,
  total: number,
): { ok: true; puntos: Puntos } | { ok: false; mensaje: string } {
  const { fuerza, velocidad, defensa } = (
    typeof entrada === "object" && entrada !== null ? entrada : {}
  ) as Record<string, unknown>;
  if (!esEnteroNoNegativo(fuerza) || !esEnteroNoNegativo(velocidad) || !esEnteroNoNegativo(defensa)) {
    return {
      ok: false,
      mensaje:
        "❌ Los puntos de Fuerza, Velocidad y Defensa tienen que ser números enteros, de 0 en adelante.",
    };
  }
  const repartidos = fuerza + velocidad + defensa;
  if (repartidos !== total) {
    return {
      ok: false,
      mensaje: `❌ Tienes que repartir exactamente ${total} puntos (has repartido ${repartidos}).`,
    };
  }
  return { ok: true, puntos: { fuerza, velocidad, defensa } };
}

/**
 * Comprueba el equipamiento que llega de fuera: arma y armadura que existen y los puntos
 * repartidos exactos. `puntosTotales` son 5 al forjar, y 8 u 11 tras pasar de ronda.
 * No lanza nunca; el mensaje se puede enseñar al alumno.
 */
export function validarEquipamiento(
  entrada: unknown,
  puntosTotales: number = PUNTOS_LIBRES,
): ResultadoEquipamiento {
  const { arma, armadura, puntos } = (
    typeof entrada === "object" && entrada !== null ? entrada : {}
  ) as Record<string, unknown>;

  if (!NOMBRES_ARMAS.some((nombre) => nombre === arma)) {
    return { ok: false, mensaje: `❌ Elige un arma: ${enumerar(NOMBRES_ARMAS)}.` };
  }
  if (!NOMBRES_ARMADURAS.some((nombre) => nombre === armadura)) {
    return { ok: false, mensaje: `❌ Elige una armadura: ${enumerar(NOMBRES_ARMADURAS)}.` };
  }

  const reparto = validarPuntos(puntos, puntosTotales);
  if (!reparto.ok) {
    return reparto;
  }
  return {
    ok: true,
    equipamiento: { arma: arma as Arma, armadura: armadura as Armadura, puntos: reparto.puntos },
  };
}
