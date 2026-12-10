import { describe, expect, it } from "vitest";
import {
  accionesPermitidas,
  eficaciaPorFatiga,
  elegirAccion,
  estaProhibida,
} from "../src/index";

// `ultimas` va de la acción más reciente a la más antigua.
describe("fatiga (docs/logica-del-juego.md §3.4)", () => {
  it("Atacar: 100 %, 80 % la segunda seguida y 60 % a partir de la tercera", () => {
    expect(eficaciaPorFatiga("atacar", [])).toBe(1);
    expect(eficaciaPorFatiga("atacar", ["atacar"])).toBe(0.8);
    expect(eficaciaPorFatiga("atacar", ["atacar", "atacar"])).toBe(0.6);
    expect(eficaciaPorFatiga("atacar", ["atacar", "atacar", "atacar", "atacar"])).toBe(0.6);
  });

  it("Atacar nunca está prohibido", () => {
    expect(estaProhibida("atacar", ["atacar", "atacar", "atacar", "atacar", "atacar"])).toBe(false);
  });

  it("Fuerte: no se puede repetir", () => {
    expect(eficaciaPorFatiga("fuerte", [])).toBe(1);
    expect(estaProhibida("fuerte", [])).toBe(false);
    expect(estaProhibida("fuerte", ["fuerte"])).toBe(true);
    expect(estaProhibida("fuerte", ["atacar", "fuerte"])).toBe(false);
  });

  it("Defender: 80 % la segunda seguida y prohibido la tercera", () => {
    expect(eficaciaPorFatiga("defender", [])).toBe(1);
    expect(eficaciaPorFatiga("defender", ["defender"])).toBe(0.8);
    expect(estaProhibida("defender", ["defender"])).toBe(false);
    expect(estaProhibida("defender", ["defender", "defender"])).toBe(true);
  });

  it("la fatiga se reinicia al cambiar de acción", () => {
    expect(eficaciaPorFatiga("atacar", ["fuerte", "atacar", "atacar"])).toBe(1);
    expect(eficaciaPorFatiga("defender", ["atacar", "defender"])).toBe(1);
    expect(estaProhibida("defender", ["atacar", "defender", "defender"])).toBe(false);
  });

  it("accionesPermitidas quita las prohibidas", () => {
    expect(accionesPermitidas([])).toEqual(["atacar", "fuerte", "defender"]);
    expect(accionesPermitidas(["fuerte"])).toEqual(["atacar", "defender"]);
    expect(accionesPermitidas(["defender", "defender"])).toEqual(["atacar", "fuerte"]);
    expect(accionesPermitidas(["defender"])).toEqual(["atacar", "fuerte", "defender"]);
  });
});

describe("elegirAccion (docs/logica-del-juego.md §5.2)", () => {
  it("ejecuta la acción más probable", () => {
    expect(elegirAccion({ atacar: 0.2, fuerte: 0.7, defender: 0.1 }, [])).toBe("fuerte");
    expect(elegirAccion({ atacar: 0.1, fuerte: 0.2, defender: 0.7 }, [])).toBe("defender");
  });

  it("si la más probable está prohibida por fatiga, hace la siguiente más probable", () => {
    expect(elegirAccion({ atacar: 0.1, fuerte: 0.6, defender: 0.3 }, ["fuerte"])).toBe("defender");
    expect(elegirAccion({ atacar: 0.3, fuerte: 0.1, defender: 0.6 }, ["defender", "defender"])).toBe(
      "atacar",
    );
  });

  it("con probabilidades iguales, gana el orden atacar, fuerte, defender", () => {
    expect(elegirAccion({ atacar: 1 / 3, fuerte: 1 / 3, defender: 1 / 3 }, [])).toBe("atacar");
    expect(elegirAccion({ atacar: 0.2, fuerte: 0.4, defender: 0.4 }, [])).toBe("fuerte");
    expect(elegirAccion({ atacar: 0, fuerte: 1, defender: 0 }, ["fuerte"])).toBe("atacar");
  });

  it("ignora probabilidades que no son números", () => {
    expect(elegirAccion({ atacar: Number.NaN, fuerte: 0.1, defender: 0.2 }, [])).toBe("defender");
    expect(
      elegirAccion({ atacar: Number.NaN, fuerte: Number.NaN, defender: Number.NaN }, []),
    ).toBe("atacar");
  });
});
