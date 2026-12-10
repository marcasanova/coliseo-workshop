"use client";

/** El aspecto de quien lucha: un gladiador con su equipo y sus colores, o el león. */
import { SPARRING, type Arma, type Armadura, type Bot } from "@coliseo/motor";
import { Gladiador, Leon, type EstadoDePersonaje } from "./gladiador";

export type Aspecto =
  | { tipo: "gladiador"; arma: Arma; armadura: Armadura; color1: string; color2: string; grito?: string }
  | { tipo: "leon" };

export const LEON: Aspecto = { tipo: "leon" };

/** Los dos de la portada y de los combates que no dicen quién lucha. */
export const ROJO: Aspecto = { tipo: "gladiador", arma: "espada", armadura: "media", color1: "#dd3a2a", color2: "#f5c542" };
export const AZUL: Aspecto = { tipo: "gladiador", arma: "tridente", armadura: "ligera", color1: "#2b63c6", color2: "#fffaf0" };

/** Los colores de los bots de sparring: no los elige nadie, son siempre los mismos. */
const COLORES_DE_BOT: Record<Exclude<Bot, "leon">, { color1: string; color2: string }> = {
  facil: { color1: "#3f9a3c", color2: "#f7e3ae" },
  medio: { color1: "#2b63c6", color2: "#d8d0bf" },
  dificil: { color1: "#1a1410", color2: "#dd3a2a" },
};

export function aspectoDeBot(bot: Bot): Aspecto {
  if (bot === "leon") {
    return LEON;
  }
  const { arma, armadura } = SPARRING[bot];
  return { tipo: "gladiador", arma, armadura, ...COLORES_DE_BOT[bot] };
}

/** El aspecto de un gladiador forjado (del torneo, del sparring o de la forja). */
export function aspectoDe(forja: { arma: Arma; armadura: Armadura; color1: string; color2: string; grito?: string }): Aspecto {
  const { arma, armadura, color1, color2, grito } = forja;
  return { tipo: "gladiador", arma, armadura, color1, color2, grito: grito || undefined };
}

/** El dibujo de un luchador. Es decorativo: lo que pasa se cuenta siempre también con texto. */
export function Personaje({ aspecto, ...estado }: EstadoDePersonaje & { aspecto: Aspecto }) {
  if (aspecto.tipo === "leon") {
    return <Leon {...estado} />;
  }
  return (
    <Gladiador
      arma={aspecto.arma}
      armadura={aspecto.armadura}
      color1={aspecto.color1}
      color2={aspecto.color2}
      {...estado}
    />
  );
}
