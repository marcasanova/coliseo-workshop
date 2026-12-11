import { describe, expect, it } from "vitest";
import { claveDeCombates, tituloDeRonda } from "./arena-textos";
import { rondaDePrueba } from "./pruebas";

const ultimo = (esDesempate: boolean, subronda: number) => ({ esDesempate, subronda, combates: [] });

describe("tituloDeRonda", () => {
  it("sin empezar: solo el nombre de la ronda", () => {
    expect(tituloDeRonda(rondaDePrueba({ subrondasJugadas: 0, ultimo: null }))).toBe("Ronda 1");
  });

  it("en una subronda: cuál de cuántas", () => {
    expect(tituloDeRonda(rondaDePrueba({ subrondasJugadas: 2, ultimo: ultimo(false, 2) }))).toBe(
      "Ronda 1 · Subronda 2 de 3",
    );
  });

  it("en un desempate", () => {
    expect(tituloDeRonda(rondaDePrueba({ subrondasJugadas: 3, completa: true, ultimo: ultimo(true, 2) }))).toBe(
      "Ronda 1 · Desempate 2",
    );
  });

  it("la tercera ronda es la final", () => {
    expect(tituloDeRonda(rondaDePrueba({ ronda: 3, ultimo: ultimo(false, 1) }))).toBe("Final · Subronda 1 de 3");
  });
});

describe("claveDeCombates", () => {
  it("sin ronda o sin combates jugados no hay clave", () => {
    expect(claveDeCombates(null)).toBeNull();
    expect(claveDeCombates(rondaDePrueba({ ultimo: null }))).toBeNull();
  });

  it("cada subronda y cada desempate de cada ronda tiene la suya", () => {
    const claves = [
      claveDeCombates(rondaDePrueba({ ronda: 1, ultimo: ultimo(false, 1) })),
      claveDeCombates(rondaDePrueba({ ronda: 1, ultimo: ultimo(false, 2) })),
      claveDeCombates(rondaDePrueba({ ronda: 1, ultimo: ultimo(true, 1) })),
      claveDeCombates(rondaDePrueba({ ronda: 2, ultimo: ultimo(false, 1) })),
      claveDeCombates(rondaDePrueba({ ronda: 3, ultimo: ultimo(true, 1) })),
    ];
    expect(new Set(claves).size).toBe(claves.length);
    expect(claves.every((clave) => typeof clave === "string" && clave.length > 0)).toBe(true);
  });

  it("la misma subronda da siempre la misma clave", () => {
    expect(claveDeCombates(rondaDePrueba())).toBe(claveDeCombates(rondaDePrueba()));
  });
});
