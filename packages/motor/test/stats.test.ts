import { describe, expect, it } from "vitest";
import { ARMADURAS, ARMAS, LEON, REGLAS_DEL_DATASET, statsDe, statsDeGladiador } from "../src/index";

const SIN_PUNTOS = { fuerza: 0, velocidad: 0, defensa: 0 };

describe("statsDe", () => {
  // Ejemplos de docs/logica-del-juego.md §2.5 (Fuerza / Velocidad / Defensa, sin puntos libres).
  it.each([
    ["lanza", "ligera", { fuerza: 7, velocidad: 18, defensa: 3 }],
    ["hacha", "pesada", { fuerza: 12, velocidad: 5, defensa: 14 }],
    ["espada", "media", { fuerza: 10, velocidad: 11, defensa: 8 }],
    ["tridente", "pesada", { fuerza: 11, velocidad: 3, defensa: 22 }],
  ] as const)("%s + %s", (arma, armadura, esperado) => {
    expect(statsDe(arma, armadura, SIN_PUNTOS)).toEqual(esperado);
  });

  it("suma los puntos libres a cada stat, sin límite por stat", () => {
    expect(statsDe("espada", "media", { fuerza: 5, velocidad: 0, defensa: 0 })).toEqual({
      fuerza: 15,
      velocidad: 11,
      defensa: 8,
    });
    expect(statsDe("lanza", "ligera", { fuerza: 1, velocidad: 2, defensa: 8 })).toEqual({
      fuerza: 8,
      velocidad: 20,
      defensa: 11,
    });
  });

  it("la velocidad de la armadura se suma a la del arma", () => {
    expect(statsDe("espada", "ligera", SIN_PUNTOS).velocidad).toBe(15);
    expect(statsDe("espada", "media", SIN_PUNTOS).velocidad).toBe(11);
    expect(statsDe("espada", "pesada", SIN_PUNTOS).velocidad).toBe(7);
  });

  it("solo el tridente da defensa entre las armas", () => {
    expect(ARMAS.tridente.defensa).toBe(8);
    expect(ARMAS.espada.defensa + ARMAS.lanza.defensa + ARMAS.hacha.defensa).toBe(0);
  });

  // Reequilibrio del 14/12/2026 (docs/logica-del-juego.md §2.3): cada arma conserva su carácter.
  it("cada arma conserva su carácter: la hacha es la más fuerte, la lanza la más rápida y el tridente el que más defiende", () => {
    const otras = (arma: keyof typeof ARMAS) => Object.entries(ARMAS).filter(([nombre]) => nombre !== arma).map(([, s]) => s);
    expect(otras("hacha").every((s) => s.fuerza < ARMAS.hacha.fuerza)).toBe(true);
    expect(otras("lanza").every((s) => s.velocidad < ARMAS.lanza.velocidad)).toBe(true);
    expect(otras("tridente").every((s) => s.defensa < ARMAS.tridente.defensa)).toBe(true);
  });

  it("con otra tabla de armas usa esa: la del dataset tiene los valores de antes del reequilibrio", () => {
    expect(statsDe("hacha", "pesada", SIN_PUNTOS, REGLAS_DEL_DATASET.armas)).toEqual({ fuerza: 16, velocidad: 5, defensa: 14 });
    expect(statsDe("lanza", "ligera", SIN_PUNTOS, REGLAS_DEL_DATASET.armas)).toEqual({ fuerza: 7, velocidad: 16, defensa: 3 });
    expect(statsDe("tridente", "pesada", SIN_PUNTOS, REGLAS_DEL_DATASET.armas)).toEqual({ fuerza: 8, velocidad: 4, defensa: 18 });
    expect(REGLAS_DEL_DATASET.armas.espada).toEqual(ARMAS.espada);
  });

  it("el león del juego pega el doble; el del dataset, un 30 % más, como antes del 14/12/2026", () => {
    expect(LEON.multiplicadorDanio).toBe(2);
    expect(REGLAS_DEL_DATASET.danioLeon).toBe(1.3);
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
    expect(statsDeGladiador(gladiador)).toEqual({ fuerza: 14, velocidad: 16, defensa: 3 });
    expect(statsDeGladiador(gladiador, REGLAS_DEL_DATASET.armas)).toEqual({ fuerza: 18, velocidad: 16, defensa: 3 });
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
