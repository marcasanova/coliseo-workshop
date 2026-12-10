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

  const { fuerza, velocidad, defensa } = (
    typeof puntos === "object" && puntos !== null ? puntos : {}
  ) as Record<string, unknown>;
  if (!esEnteroNoNegativo(fuerza) || !esEnteroNoNegativo(velocidad) || !esEnteroNoNegativo(defensa)) {
    return {
      ok: false,
      mensaje:
        "❌ Los puntos de Fuerza, Velocidad y Defensa tienen que ser números enteros, de 0 en adelante.",
    };
  }
  const repartidos = fuerza + velocidad + defensa;
  if (repartidos !== puntosTotales) {
    return {
      ok: false,
      mensaje: `❌ Tienes que repartir exactamente ${puntosTotales} puntos (has repartido ${repartidos}).`,
    };
  }

  return {
    ok: true,
    equipamiento: {
      arma: arma as Arma,
      armadura: armadura as Armadura,
      puntos: { fuerza, velocidad, defensa },
    },
  };
}
