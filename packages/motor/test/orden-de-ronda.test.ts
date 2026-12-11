import { describe, expect, it } from "vitest";
import {
  ordenDeRonda,
  TORNEO,
  validarPuntos,
  type CombateDeDesempate,
  type ResultadoDuelo,
} from "../src/index";

const gana = (a: string, b: string | null): ResultadoDuelo => ({ a, b, resultado: "a" });
const empatan = (a: string, b: string): ResultadoDuelo => ({ a, b, resultado: "empate" });

/** Combate de desempate que gana `a`, con la vida con la que acaba cada uno. */
const desempate = (
  a: string,
  b: string,
  cambios: Partial<CombateDeDesempate> = {},
): CombateDeDesempate => ({ a, b, resultado: "a", vidaA: 40, vidaB: 0, semilla: 1, ...cambios });

describe("ordenDeRonda", () => {
  const ids = ["A", "B", "C", "D"];

  it("sin empates, ordena por puntos y no hay nada pendiente", () => {
    // D 9 · C 6 · B 3 · A 0. Los combates contra el león (b = null) puntúan igual.
    const resultados = [
      gana("D", "A"),
      gana("D", "B"),
      gana("D", "C"),
      gana("C", "A"),
      gana("C", null),
      gana("B", "A"),
    ];
    expect(ordenDeRonda(ids, resultados, [], { plazas: 2 })).toEqual({
      orden: ["D", "C", "B", "A"],
      pendientes: [],
    });
  });

  it("un empate que no afecta al corte no necesita desempate y respeta el orden de la lista", () => {
    // A 3 · B 3 · C 0 · D 0, con 2 plazas.
    const resultados = [gana("A", "C"), gana("B", "D")];
    expect(ordenDeRonda(ids, resultados, [], { plazas: 2 })).toEqual({
      orden: ["A", "B", "C", "D"],
      pendientes: [],
    });
    expect(ordenDeRonda(["D", "C", "B", "A"], resultados, [], { plazas: 2 }).orden).toEqual([
      "B",
      "A",
      "D",
      "C",
    ]);
  });

  it("un empate justo en el corte queda pendiente de desempate", () => {
    // A 6 · B 3 · C 3 · D 0, con 2 plazas: B y C se juegan la segunda.
    const resultados = [gana("A", "D"), gana("A", null), gana("B", "D"), gana("C", null)];
    expect(ordenDeRonda(ids, resultados, [], { plazas: 2 })).toEqual({
      orden: ["A", "B", "C", "D"],
      pendientes: [["B", "C"]],
    });
  });

  it("el desempate decide quién queda por delante", () => {
    const resultados = [gana("A", "D"), gana("A", null), gana("B", "D"), gana("C", null)];
    const { orden, pendientes } = ordenDeRonda(ids, resultados, [[desempate("C", "B")]], { plazas: 2 });
    expect(orden).toEqual(["A", "C", "B", "D"]);
    expect(pendientes).toEqual([]);
  });

  it("si el desempate acaba en empate, sigue pendiente", () => {
    const resultados = [gana("A", "D"), gana("A", null), gana("B", "D"), gana("C", null)];
    const tabla = desempate("B", "C", { resultado: "empate", vidaA: 0, vidaB: 0 });
    expect(ordenDeRonda(ids, resultados, [[tabla]], { plazas: 2 }).pendientes).toEqual([["B", "C"]]);
    // Y lo resuelve la segunda tanda.
    const { orden, pendientes } = ordenDeRonda(ids, resultados, [[tabla], [desempate("C", "B")]], {
      plazas: 2,
    });
    expect(orden).toEqual(["A", "C", "B", "D"]);
    expect(pendientes).toEqual([]);
  });

  it("tres empatados por una plaza: mini-liga; si uno gana a los dos, pasa y el resto no importa", () => {
    // A 3 · B 3 · C 3 · D 0, con 1 plaza.
    const resultados = [gana("A", "D"), gana("B", "D"), gana("C", "D")];
    expect(ordenDeRonda(ids, resultados, [], { plazas: 1 }).pendientes).toEqual([["A", "B", "C"]]);

    const liga = [desempate("B", "A"), desempate("B", "C"), desempate("A", "C")];
    expect(ordenDeRonda(ids, resultados, [liga], { plazas: 1 })).toEqual({
      orden: ["B", "A", "C", "D"],
      pendientes: [],
    });
  });

  it("tres empatados por dos plazas: si en la mini-liga empatan los dos de abajo, ya no importa", () => {
    // B gana a los dos; A y C empatan entre sí. Con 2 plazas, A y C se siguen jugando la segunda.
    const resultados = [gana("A", "D"), gana("B", "D"), gana("C", "D")];
    const liga = [
      desempate("B", "A"),
      desempate("B", "C"),
      desempate("A", "C", { resultado: "empate", vidaA: 0, vidaB: 0 }),
    ];
    expect(ordenDeRonda(ids, resultados, [liga], { plazas: 2 }).pendientes).toEqual([["A", "C"]]);
    expect(ordenDeRonda(ids, resultados, [liga], { plazas: 1 }).pendientes).toEqual([]);
  });

  it("empate circular en la mini-liga: se repite entre los tres", () => {
    const resultados = [gana("A", "D"), gana("B", "D"), gana("C", "D")];
    const circular = [desempate("A", "B"), desempate("B", "C"), desempate("C", "A")];
    expect(ordenDeRonda(ids, resultados, [circular], { plazas: 1 }).pendientes).toEqual([
      ["A", "B", "C"],
    ]);
    const segunda = [desempate("C", "A"), desempate("C", "B"), desempate("A", "B")];
    expect(ordenDeRonda(ids, resultados, [circular, segunda], { plazas: 1 })).toEqual({
      orden: ["C", "A", "B", "D"],
      pendientes: [],
    });
  });

  describe("en la final importa el orden de todos", () => {
    const finalistas = ["A", "B", "C"];

    it("empate por el segundo puesto: desempate entre esos dos", () => {
      const resultados = [gana("A", "B"), empatan("B", "C"), gana("A", "C")];
      // A 6 · B 1 · C 1
      expect(ordenDeRonda(finalistas, resultados, [], { plazas: "todas" })).toEqual({
        orden: ["A", "B", "C"],
        pendientes: [["B", "C"]],
      });
    });

    it("triple empate: mini-triangular entre los tres", () => {
      const circular = [gana("A", "B"), gana("B", "C"), gana("C", "A")];
      expect(ordenDeRonda(finalistas, circular, [], { plazas: "todas" }).pendientes).toEqual([
        ["A", "B", "C"],
      ]);
      const liga = [desempate("C", "A"), desempate("C", "B"), desempate("B", "A")];
      expect(ordenDeRonda(finalistas, circular, [liga], { plazas: "todas" })).toEqual({
        orden: ["C", "B", "A"],
        pendientes: [],
      });
    });

    it("dos empates a la vez se desempatan en la misma tanda", () => {
      // A 3 · B 3 · C 0 · D 0, y aquí importan todos los puestos.
      const resultados = [gana("A", "C"), gana("B", "D")];
      expect(ordenDeRonda(ids, resultados, [], { plazas: "todas" }).pendientes).toEqual([
        ["A", "B"],
        ["C", "D"],
      ]);
      const tanda = [desempate("B", "A"), desempate("C", "D")];
      expect(ordenDeRonda(ids, resultados, [tanda], { plazas: "todas" })).toEqual({
        orden: ["B", "A", "C", "D"],
        pendientes: [],
      });
    });
  });

  describe("tope de desempates", () => {
    const finalistas = ["A", "B", "C"];
    const circular = [gana("A", "B"), gana("B", "C"), gana("C", "A")];
    const tanda = (vidas: [number, number, number]) => [
      desempate("A", "B", { vidaA: vidas[0], semilla: 11 }),
      desempate("B", "C", { vidaA: vidas[1], semilla: 12 }),
      desempate("C", "A", { vidaA: vidas[2], semilla: 13 }),
    ];

    it("hay un máximo de tandas", () => {
      expect(TORNEO.maxDesempates).toBe(3);
    });

    it("antes del tope, un empate que se repite sigue pendiente", () => {
      const dos = [tanda([10, 20, 30]), tanda([10, 20, 30])];
      expect(ordenDeRonda(finalistas, circular, dos, { plazas: "todas" }).pendientes).toEqual([
        ["A", "B", "C"],
      ]);
    });

    it("agotadas las tandas, decide la vida con la que acabaron la última", () => {
      // En la última tanda: A acaba con 10, B con 50 y C con 30 (los que pierden, con 0).
      const tres = [tanda([99, 1, 1]), tanda([1, 99, 1]), tanda([10, 50, 30])];
      expect(ordenDeRonda(finalistas, circular, tres, { plazas: "todas" })).toEqual({
        orden: ["B", "C", "A"],
        pendientes: [],
      });
    });

    it("el tope también vale para los que siguen empatados cuando uno ya se ha separado", () => {
      // En la tercera tanda B gana a los dos, y A y C empatan entre sí: ya no juegan más.
      const ultima = [
        desempate("B", "A", { vidaA: 30 }),
        desempate("B", "C", { vidaA: 30 }),
        desempate("A", "C", { resultado: "empate", vidaA: 5, vidaB: 12 }),
      ];
      const tres = [tanda([1, 1, 1]), tanda([1, 1, 1]), ultima];
      expect(ordenDeRonda(finalistas, circular, tres, { plazas: "todas" })).toEqual({
        orden: ["B", "C", "A"],
        pendientes: [],
      });
      // Con una tanda menos jugada, A y C todavía tendrían que desempatar.
      const dos = [tanda([1, 1, 1]), ultima];
      expect(ordenDeRonda(finalistas, circular, dos, { plazas: "todas" }).pendientes).toEqual([
        ["A", "C"],
      ]);
    });

    it("si ni la vida desempata, decide un sorteo que sale siempre igual con los mismos combates", () => {
      const tres = [tanda([20, 20, 20]), tanda([20, 20, 20]), tanda([20, 20, 20])];
      const una = ordenDeRonda(finalistas, circular, tres, { plazas: "todas" });
      const otra = ordenDeRonda(finalistas, circular, tres, { plazas: "todas" });
      expect(una.pendientes).toEqual([]);
      expect([...una.orden].sort()).toEqual(["A", "B", "C"]);
      expect(otra).toEqual(una);
    });
  });

  it("no acepta equipos repetidos", () => {
    expect(() => ordenDeRonda(["A", "A"], [], [], { plazas: 1 })).toThrow("repetidos");
  });
});

describe("validarPuntos", () => {
  it("acepta un reparto exacto de enteros", () => {
    expect(validarPuntos({ fuerza: 1, velocidad: 2, defensa: 0 }, 3)).toEqual({
      ok: true,
      puntos: { fuerza: 1, velocidad: 2, defensa: 0 },
    });
  });

  it("rechaza repartir de más o de menos", () => {
    expect(validarPuntos({ fuerza: 1, velocidad: 1, defensa: 0 }, 3)).toEqual({
      ok: false,
      mensaje: "❌ Tienes que repartir exactamente 3 puntos (has repartido 2).",
    });
  });

  it("rechaza lo que no son enteros de 0 en adelante", () => {
    for (const puntos of [null, "3", { fuerza: 3 }, { fuerza: 4, velocidad: -1, defensa: 0 }]) {
      expect(validarPuntos(puntos, 3)).toEqual({
        ok: false,
        mensaje:
          "❌ Los puntos de Fuerza, Velocidad y Defensa tienen que ser números enteros, de 0 en adelante.",
      });
    }
  });
});
