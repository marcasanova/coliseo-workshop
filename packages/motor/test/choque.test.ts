import { describe, expect, it } from "vitest";
import { danioBase, resolverChoque, type Accion, type Combatiente, type Stats } from "../src/index";
import { azarFijo } from "./ayudas";

// Con estos stats y sin azar: Atacar = 12, Fuerte = 16, Defender (contraataque) = 2.
const BASE: Stats = { fuerza: 10, velocidad: 10, defensa: 0 };

function combatiente(accion: Accion, cambios: Partial<Combatiente> = {}): Combatiente {
  return { stats: BASE, accion, fatiga: 1, furia: false, esLeon: false, ...cambios };
}

function choque(a: Combatiente, b: Combatiente, azar = azarFijo(), danioLeon?: number) {
  return resolverChoque(a, b, azar, danioLeon);
}

describe("daño base de cada acción (§3.1)", () => {
  it("Atacar = 4 + 0,8 · Velocidad", () => {
    expect(danioBase("atacar", { fuerza: 0, velocidad: 10, defensa: 0 })).toBeCloseTo(12);
    expect(danioBase("atacar", { fuerza: 99, velocidad: 18, defensa: 99 })).toBeCloseTo(18.4);
  });

  it("Fuerte = 4 + 1,2 · Fuerza", () => {
    expect(danioBase("fuerte", { fuerza: 10, velocidad: 0, defensa: 0 })).toBeCloseTo(16);
    expect(danioBase("fuerte", { fuerza: 15, velocidad: 99, defensa: 99 })).toBeCloseTo(22);
  });

  it("Defender (contraataque) = 2 + 0,6 · Defensa", () => {
    expect(danioBase("defender", { fuerza: 0, velocidad: 0, defensa: 0 })).toBeCloseTo(2);
    expect(danioBase("defender", { fuerza: 99, velocidad: 99, defensa: 18 })).toBeCloseTo(12.8);
  });
});

describe("matriz de choques (§3.2): daño que recibe cada uno", () => {
  it.each([
    // [acción de A, acción de B, daño que recibe A, daño que recibe B]
    ["atacar", "atacar", 12, 12], // ambos reciben el Atacar del otro
    ["atacar", "fuerte", 0, 12], // A corta la carga de B
    ["atacar", "defender", 2, 0], // B bloquea y contraataca
    ["fuerte", "atacar", 12, 0], // B corta la carga de A
    ["fuerte", "fuerte", 16, 16], // ambos reciben el Fuerte del otro
    ["fuerte", "defender", 0, 20], // A rompe la guardia: Fuerte × 1,25
    ["defender", "atacar", 0, 2], // A bloquea y contraataca
    ["defender", "fuerte", 20, 0], // B rompe la guardia de A
    ["defender", "defender", 0, 0], // nadie recibe daño
  ] as const)("%s contra %s", (accionA, accionB, danioA, danioB) => {
    expect(choque(combatiente(accionA), combatiente(accionB))).toEqual({ danioA, danioB });
  });
});

describe("choque igual: el más rápido hace +25 % (§3.2)", () => {
  const rapido: Stats = { fuerza: 10, velocidad: 15, defensa: 0 }; // Atacar = 16

  it("Atacar contra Atacar", () => {
    const resultado = choque(combatiente("atacar", { stats: rapido }), combatiente("atacar"));
    expect(resultado).toEqual({ danioA: 12, danioB: 20 }); // 16 × 1,25
  });

  it("Fuerte contra Fuerte", () => {
    const resultado = choque(combatiente("fuerte"), combatiente("fuerte", { stats: rapido }));
    expect(resultado).toEqual({ danioA: 20, danioB: 16 }); // 16 × 1,25
  });

  it("con la misma Velocidad no hay bonus", () => {
    expect(choque(combatiente("fuerte"), combatiente("fuerte"))).toEqual({ danioA: 16, danioB: 16 });
  });

  it("la Velocidad no da bonus cuando las acciones son distintas", () => {
    const resultado = choque(combatiente("atacar", { stats: rapido }), combatiente("fuerte"));
    expect(resultado).toEqual({ danioA: 0, danioB: 16 });
  });
});

describe("Defensa del que recibe (§3.6)", () => {
  it("cada punto de Defensa reduce el daño un 2 %", () => {
    const conDefensa: Stats = { fuerza: 10, velocidad: 10, defensa: 10 };
    const resultado = choque(combatiente("fuerte"), combatiente("fuerte", { stats: conDefensa }));
    expect(resultado.danioB).toBe(13); // 16 × 0,8 = 12,8
    expect(resultado.danioA).toBe(16); // A no tiene Defensa
  });

  it("reduce también el Fuerte que rompe la guardia y el contraataque", () => {
    const muro: Stats = { fuerza: 10, velocidad: 10, defensa: 25 };
    expect(choque(combatiente("fuerte"), combatiente("defender", { stats: muro })).danioB).toBe(10); // 20 × 0,5
    expect(choque(combatiente("atacar", { stats: muro }), combatiente("defender")).danioA).toBe(1); // 2 × 0,5
  });

  it("el daño nunca es negativo, por mucha Defensa que haya", () => {
    const imposible: Stats = { fuerza: 10, velocidad: 10, defensa: 80 };
    expect(choque(combatiente("fuerte"), combatiente("fuerte", { stats: imposible })).danioB).toBe(0);
  });
});

describe("fatiga en el choque (§3.4)", () => {
  it("reduce el daño de Atacar", () => {
    expect(choque(combatiente("atacar", { fatiga: 0.8 }), combatiente("fuerte")).danioB).toBe(10); // 9,6
    expect(choque(combatiente("atacar", { fatiga: 0.6 }), combatiente("fuerte")).danioB).toBe(7); // 7,2
  });

  it("Defender al 80 % contraataca menos y deja pasar el 20 % del Atacar", () => {
    const defensor: Stats = { fuerza: 10, velocidad: 10, defensa: 10 }; // contraataque = 8
    const resultado = choque(
      combatiente("atacar", { stats: { fuerza: 10, velocidad: 20, defensa: 0 } }), // Atacar = 20
      combatiente("defender", { stats: defensor, fatiga: 0.8 }),
    );
    expect(resultado.danioA).toBe(6); // 8 × 0,8 = 6,4
    expect(resultado.danioB).toBe(3); // 20 × 0,8 (Defensa 10) × 0,2 = 3,2
  });

  it("Defender al 100 % no deja pasar nada del Atacar", () => {
    expect(choque(combatiente("atacar"), combatiente("defender")).danioB).toBe(0);
  });

  it("la fatiga de Defender no cambia el Fuerte que recibe", () => {
    expect(choque(combatiente("fuerte"), combatiente("defender", { fatiga: 0.8 })).danioB).toBe(20);
  });
});

describe("furia (§3.5) y león (§6)", () => {
  it("en furia se hace un 20 % más de daño", () => {
    expect(choque(combatiente("fuerte", { furia: true }), combatiente("defender")).danioB).toBe(24); // 20 × 1,2
    expect(choque(combatiente("atacar", { furia: true }), combatiente("atacar"))).toEqual({
      danioA: 12,
      danioB: 14, // 12 × 1,2 = 14,4
    });
  });

  it("la furia también sube el contraataque", () => {
    const defensor: Stats = { fuerza: 10, velocidad: 10, defensa: 30 }; // contraataque = 20
    const resultado = choque(combatiente("atacar"), combatiente("defender", { stats: defensor, furia: true }));
    expect(resultado.danioA).toBe(24);
  });

  it("el león hace el doble de daño", () => {
    expect(choque(combatiente("fuerte", { esLeon: true }), combatiente("defender")).danioB).toBe(40); // 20 × 2
  });

  it("con otro multiplicador del león (el del dataset), pega lo que se le dice", () => {
    expect(choque(combatiente("fuerte", { esLeon: true }), combatiente("defender"), azarFijo(), 1.3).danioB).toBe(26); // 20 × 1,3
    expect(choque(combatiente("fuerte"), combatiente("defender"), azarFijo(), 1.3).danioB).toBe(20);
  });

  it("los multiplicadores se acumulan", () => {
    const resultado = choque(
      combatiente("atacar", { fatiga: 0.8, furia: true, esLeon: true }),
      combatiente("fuerte", { stats: { fuerza: 10, velocidad: 10, defensa: 10 } }),
    );
    expect(resultado.danioB).toBe(18); // 12 × 0,8 × 1,2 × 2 × 0,8 = 18,43
  });
});

describe("azar del golpe: ±15 % (§3.6)", () => {
  it("va de −15 % a +15 %", () => {
    const fuerte = combatiente("fuerte");
    const defensor = combatiente("defender");
    expect(choque(fuerte, defensor, azarFijo(0)).danioB).toBe(17); // 20 × 0,85
    expect(choque(fuerte, defensor, azarFijo(0.999999)).danioB).toBe(23); // 20 × 1,15
  });

  it("el daño se redondea al entero más cercano", () => {
    const resultado = choque(combatiente("atacar"), combatiente("atacar"), azarFijo(0.25)); // 12 × 0,925 = 11,1
    expect(resultado).toEqual({ danioA: 11, danioB: 11 });
  });

  it("consume un valor de azar por cada golpe que se produce", () => {
    const casos: Array<[Accion, Accion, number]> = [
      ["atacar", "atacar", 2],
      ["fuerte", "fuerte", 2],
      ["atacar", "fuerte", 1],
      ["fuerte", "defender", 1],
      ["atacar", "defender", 1],
      ["defender", "defender", 0],
    ];
    for (const [accionA, accionB, esperadas] of casos) {
      const azar = azarFijo();
      choque(combatiente(accionA), combatiente(accionB), azar);
      expect(azar.llamadas, `${accionA} contra ${accionB}`).toBe(esperadas);
    }
  });

  it("con Defender fatigado hay dos golpes: lo que pasa del Atacar y el contraataque", () => {
    const azar = azarFijo();
    choque(combatiente("atacar"), combatiente("defender", { fatiga: 0.8 }), azar);
    expect(azar.llamadas).toBe(2);
  });
});
