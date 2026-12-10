// @vitest-environment happy-dom
import { BOTS, SPARRING } from "@coliseo/motor";
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { aspectoDe, aspectoDeBot, LEON, Personaje } from "./personaje";

afterEach(cleanup);

describe("aspectoDeBot", () => {
  it("el león es el león y los demás bots llevan el equipo con el que luchan", () => {
    expect(aspectoDeBot("leon")).toEqual({ tipo: "leon" });
    for (const bot of ["facil", "medio", "dificil"] as const) {
      expect(aspectoDeBot(bot)).toMatchObject({ tipo: "gladiador", arma: SPARRING[bot].arma, armadura: SPARRING[bot].armadura });
    }
  });

  it("cada bot tiene sus colores, distintos de los de los otros", () => {
    const colores = BOTS.filter((bot) => bot !== "leon").map((bot) => {
      const aspecto = aspectoDeBot(bot);
      return aspecto.tipo === "gladiador" ? `${aspecto.color1} ${aspecto.color2}` : "";
    });
    expect(new Set(colores).size).toBe(3);
  });
});

describe("aspectoDe", () => {
  const FORJA = { nombre: "Lobo", arma: "lanza", armadura: "ligera", color1: "#111111", color2: "#222222", grito: "¡Auuu!" } as const;

  it("se queda con el arma, la armadura, los colores y el grito de la forja", () => {
    expect(aspectoDe(FORJA)).toEqual({
      tipo: "gladiador",
      arma: "lanza",
      armadura: "ligera",
      color1: "#111111",
      color2: "#222222",
      grito: "¡Auuu!",
    });
  });

  it("sin grito, no hay bocadillo que enseñar", () => {
    expect(aspectoDe({ ...FORJA, grito: "" })).toMatchObject({ grito: undefined });
  });
});

describe("Personaje", () => {
  it("dibuja un gladiador o el león, según el aspecto, y le pasa cómo está", () => {
    const { container } = render(
      <>
        <Personaje aspecto={aspectoDe({ arma: "hacha", armadura: "pesada", color1: "#111111", color2: "#222222" })} pose="fuerte" />
        <Personaje aspecto={LEON} ko />
      </>,
    );
    const [gladiador, leon] = [...container.querySelectorAll("svg")];
    expect([...gladiador!.classList]).toEqual(expect.arrayContaining(["personaje", "gladiador", "personaje--fuerte"]));
    expect([...leon!.classList]).toEqual(expect.arrayContaining(["personaje", "leon", "personaje--ko"]));
  });
});
