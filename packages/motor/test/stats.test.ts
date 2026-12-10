import { describe, expect, it } from "vitest";
import { ARMADURAS, ARMAS, LEON, statsDe, statsDeGladiador } from "../src/index";

const SIN_PUNTOS = { fuerza: 0, velocidad: 0, defensa: 0 };

describe("statsDe", () => {
  // Ejemplos de docs/logica-del-juego.md §2.5 (Fuerza / Velocidad / Defensa, sin puntos libres).
  it.each([
    ["lanza", "ligera", { fuerza: 7, velocidad: 18, defensa: 3 }],
    ["hacha", "pesada", { fuerza: 15, velocidad: 2, defensa: 14 }],
    ["espada", "media", { fuerza: 10, velocidad: 10, defensa: 8 }],
    ["tridente", "pesada", { fuerza: 8, velocidad: 4, defensa: 18 }],
  ] as const)("%s + %s", (arma, armadura, esperado) => {
    expect(statsDe(arma, armadura, SIN_PUNTOS)).toEqual(esperado);
  });

  it("suma los puntos libres a cada stat, sin límite por stat", () => {
    expect(statsDe("espada", "media", { fuerza: 5, velocidad: 0, defensa: 0 })).toEqual({
      fuerza: 15,
      velocidad: 10,
      defensa: 8,
    });
    expect(statsDe("lanza", "ligera", { fuerza: 1, velocidad: 2, defensa: 8 })).toEqual({
      fuerza: 8,
      velocidad: 20,
      defensa: 11,
    });
  });

  it("la velocidad de la armadura se suma a la del arma", () => {
    expect(statsDe("espada", "ligera", SIN_PUNTOS).velocidad).toBe(14);
    expect(statsDe("espada", "media", SIN_PUNTOS).velocidad).toBe(10);
    expect(statsDe("espada", "pesada", SIN_PUNTOS).velocidad).toBe(6);
  });

  it("solo el tridente da defensa entre las armas", () => {
    expect(ARMAS.tridente.defensa).toBe(4);
    expect(ARMAS.espada.defensa + ARMAS.lanza.defensa + ARMAS.hacha.defensa).toBe(0);
  });

  it("las armaduras no dan fuerza", () => {
    expect(Object.keys(ARMADURAS.ligera).sort()).toEqual(["defensa", "velocidad"]);
  });
});

describe("statsDeGladiador", () => {
  const decisor = () => ({ atacar: 1, fuerte: 0, defender: 0 });

  it("usa arma, armadura y puntos del gladiador", () => {
    const gladiador = {
      id: "g1",
      nombre: "Espartaco",
      arma: "hacha",
      armadura: "ligera",
      puntos: { fuerza: 2, velocidad: 3, defensa: 0 },
      decisor,
    } as const;
    expect(statsDeGladiador(gladiador)).toEqual({ fuerza: 17, velocidad: 13, defensa: 3 });
  });

  it("el león tiene stats fijos, sin arma ni armadura", () => {
    const leon = {
      id: "leon",
      nombre: "León",
      arma: null,
      armadura: null,
      puntos: SIN_PUNTOS,
      decisor,
      esLeon: true,
    } as const;
    expect(statsDeGladiador(leon)).toEqual({ fuerza: 12, velocidad: 10, defensa: 6 });
    expect(LEON.stats).toEqual({ fuerza: 12, velocidad: 10, defensa: 6 });
  });
});
