"use client";

import type { Puntos } from "@coliseo/motor";
import { NOMBRE_STAT, STATS } from "./textos";

interface Props {
  puntos: Puntos;
  /** Cuántos puntos hay que repartir en total. */
  total: number;
  alCambiar: (puntos: Puntos) => void;
  desactivado?: boolean;
}

/** Cuántos puntos se han repartido ya. */
export function repartidos(puntos: Puntos): number {
  return puntos.fuerza + puntos.velocidad + puntos.defensa;
}

/**
 * Reparto de puntos entre Fuerza, Velocidad y Defensa con botones de más y menos: no deja
 * pasarse del total ni bajar de cero. Lo usan la forja (5 puntos) y los puntos extra (3).
 */
export function RepartoDePuntos({ puntos, total, alCambiar, desactivado = false }: Props) {
  const quedan = total - repartidos(puntos);

  return (
    <div className="reparto">
      {STATS.map((stat) => (
        <p key={stat}>
          <button
            type="button"
            aria-label={`Menos ${NOMBRE_STAT[stat]}`}
            disabled={desactivado || puntos[stat] <= 0}
            onClick={() => alCambiar({ ...puntos, [stat]: puntos[stat] - 1 })}
          >
            −
          </button>{" "}
          <button
            type="button"
            aria-label={`Más ${NOMBRE_STAT[stat]}`}
            disabled={desactivado || quedan <= 0}
            onClick={() => alCambiar({ ...puntos, [stat]: puntos[stat] + 1 })}
          >
            +
          </button>{" "}
          {NOMBRE_STAT[stat]}: <strong>+{puntos[stat]}</strong>
        </p>
      ))}
      <p>
        {quedan === 0
          ? `✅ Has repartido los ${total} puntos.`
          : `Te quedan ${quedan} de ${total} puntos por repartir.`}
      </p>
    </div>
  );
}
