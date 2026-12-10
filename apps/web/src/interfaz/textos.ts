/** Nombres para enseñar: armas, armaduras, bots y stats. */
import type { Arma, Armadura, Bot, Stats } from "@coliseo/motor";

export const NOMBRE_ARMA: Record<Arma, string> = {
  espada: "Espada",
  lanza: "Lanza",
  hacha: "Hacha",
  tridente: "Tridente",
};

export const NOMBRE_ARMADURA: Record<Armadura, string> = {
  ligera: "Ligera",
  media: "Media",
  pesada: "Pesada",
};

export const NOMBRE_BOT: Record<Bot, string> = {
  facil: "Bot fácil",
  medio: "Bot medio",
  dificil: "Bot difícil",
  leon: "León",
};

export const NOMBRE_STAT: Record<keyof Stats, string> = {
  fuerza: "Fuerza",
  velocidad: "Velocidad",
  defensa: "Defensa",
};

export const STATS: ReadonlyArray<keyof Stats> = ["fuerza", "velocidad", "defensa"];

/** Una nota de 0 a 1 escrita como «52 %»; una raya si no hay nota. */
export function nota(valor: number | null): string {
  return valor === null ? "—" : `${Math.round(valor * 100)} %`;
}

/** La hora de un instante, en la hora de Madrid: «10:42». */
export function hora(instante: string): string {
  return new Intl.DateTimeFormat("es-ES", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Madrid",
  }).format(new Date(instante));
}
