import { describe, expect, it } from "vitest";
import {
  calendarioTriangular,
  clasificar,
  cortes,
  crearAzar,
  emparejar,
  gruposEmpatados,
  planDelTorneo,
  plazasRonda2,
  rankingFinal,
  todosContraTodos,
  type ResultadoDuelo,
} from "../src/index";

const equipos = (n: number) => Array.from({ length: n }, (_, i) => `e${i + 1}`);

describe("planDelTorneo (docs/torneo.md §1)", () => {
  it("con 10 equipos: ronda 1 con 10, ronda 2 con 5 y final con 3", () => {
    expect(planDelTorneo(10)).toEqual([
      { ronda: 1, participantes: 10, subrondas: 5, puntosLibres: 5, conLeon: false },
      { ronda: 2, participantes: 5, subrondas: 3, puntosLibres: 8, conLeon: true },
      { ronda: 3, participantes: 3, subrondas: 3, puntosLibres: 11, conLeon: false },
    ]);
  });

  it("con 7 equipos hay león en la ronda 1 y no en la ronda 2", () => {
    const plan = planDelTorneo(7);
    expect(plan.map((e) => [e.ronda, e.participantes, e.conLeon])).toEqual([
      [1, 7, true],
      [2, 4, false],
      [3, 3, false],
    ]);
  });

  it("con 4, 5 o 6 equipos se salta la ronda 2 y la final se juega con +3 puntos", () => {
    for (const n of [4, 5, 6]) {
      expect(planDelTorneo(n)).toEqual([
        { ronda: 1, participantes: n, subrondas: 5, puntosLibres: 5, conLeon: n % 2 === 1 },
        { ronda: 3, participantes: 3, subrondas: 3, puntosLibres: 8, conLeon: false },
      ]);
    }
  });

  it("con 3 equipos se juega solo la final", () => {
    expect(planDelTorneo(3)).toEqual([
      { ronda: 3, participantes: 3, subrondas: 3, puntosLibres: 5, conLeon: false },
    ]);
  });

  it("con 2 equipos, final directa entre los dos", () => {
    expect(planDelTorneo(2)).toEqual([
      { ronda: 3, participantes: 2, subrondas: 3, puntosLibres: 5, conLeon: false },
    ]);
  });

  it("con menos de 2 equipos no hay torneo", () => {
    expect(() => planDelTorneo(1)).toThrow();
    expect(() => planDelTorneo(0)).toThrow();
    expect(() => planDelTorneo(2.5)).toThrow();
  });

  it("en la final nunca hay león", () => {
    for (let n = 2; n <= 30; n++) {
      expect(planDelTorneo(n).at(-1)).toMatchObject({ ronda: 3, conLeon: false });
    }
  });
});

describe("plazasRonda2", () => {
  it("pasa la mitad con más puntos, redondeando hacia arriba", () => {
    expect([7, 8, 9, 10, 11, 20].map(plazasRonda2)).toEqual([4, 4, 5, 5, 6, 10]);
  });
});

describe("emparejar (docs/torneo.md §1 y §2)", () => {
  it("con número par, todos tienen rival y nadie sobra", () => {
    const ids = equipos(10);
    const { duelos, descansa } = emparejar(ids, crearAzar(1), { leon: true });
    expect(duelos).toHaveLength(5);
    expect(descansa).toBeNull();
    expect(duelos.every((d) => d.b !== null)).toBe(true);
    expect(duelos.flatMap((d) => [d.a, d.b]).sort()).toEqual([...ids].sort());
  });

  it("con número impar, el que sobra combate contra el león", () => {
    const ids = equipos(7);
    const { duelos, descansa } = emparejar(ids, crearAzar(1), { leon: true });
    expect(duelos).toHaveLength(4);
    expect(descansa).toBeNull();
    expect(duelos.filter((d) => d.b === null)).toHaveLength(1);
    const todos = duelos.flatMap((d) => (d.b === null ? [d.a] : [d.a, d.b]));
    expect(todos.sort()).toEqual([...ids].sort());
  });

  it("sin león, el que sobra descansa", () => {
    const ids = equipos(3);
    const { duelos, descansa } = emparejar(ids, crearAzar(1), { leon: false });
    expect(duelos).toHaveLength(1);
    expect(duelos[0]?.b).not.toBeNull();
    expect(ids).toContain(descansa);
    expect([duelos[0]?.a, duelos[0]?.b, descansa].sort()).toEqual([...ids].sort());
  });

  it("es determinista con la misma semilla y cambia con otra", () => {
    const ids = equipos(10);
    expect(emparejar(ids, crearAzar(5), { leon: true })).toEqual(emparejar(ids, crearAzar(5), { leon: true }));
    const distintos = new Set(
      [1, 2, 3, 4, 5, 6].map((semilla) => JSON.stringify(emparejar(ids, crearAzar(semilla), { leon: true }))),
    );
    expect(distintos.size).toBeGreaterThan(3);
  });

  it("el sorteo es parejo: a todos les toca el león más o menos igual", () => {
    const ids = equipos(5);
    const azar = crearAzar(9);
    const veces: Record<string, number> = {};
    for (let i = 0; i < 5000; i++) {
      const contraLeon = emparejar(ids, azar, { leon: true }).duelos.find((d) => d.b === null);
      if (contraLeon) veces[contraLeon.a] = (veces[contraLeon.a] ?? 0) + 1;
    }
    for (const id of ids) {
      expect(veces[id] ?? 0, id).toBeGreaterThan(850);
      expect(veces[id] ?? 0, id).toBeLessThan(1150);
    }
  });

  it("en una ronda, a nadie le toca el león dos veces mientras quede alguien que no lo ha tenido", () => {
    // Con 5 gladiadores: la ronda 2 de 10 equipos (3 subrondas) y la ronda 1 de 5 (5 subrondas).
    for (let semilla = 1; semilla <= 200; semilla++) {
      const azar = crearAzar(semilla);
      const yaConLeon: string[] = [];
      for (let subronda = 1; subronda <= 5; subronda++) {
        const contraLeon = emparejar(equipos(5), azar, { leon: true, yaConLeon }).duelos.find((d) => d.b === null);
        expect(contraLeon, `semilla ${semilla}, subronda ${subronda}`).toBeDefined();
        expect(yaConLeon, `semilla ${semilla}, subronda ${subronda}`).not.toContain(contraLeon?.a);
        yaConLeon.push(contraLeon?.a as string);
      }
      expect([...yaConLeon].sort()).toEqual(equipos(5));
    }
  });

  it("si ya lo han tenido todos, le toca a uno de los que menos veces lo han tenido", () => {
    const ids = equipos(3);
    for (let semilla = 1; semilla <= 50; semilla++) {
      const { duelos } = emparejar(ids, crearAzar(semilla), { leon: true, yaConLeon: ["e1", "e2", "e3", "e1"] });
      expect(["e2", "e3"]).toContain(duelos.find((d) => d.b === null)?.a);
    }
  });

  it("entre los que no lo han tenido, se sortea a quién le toca", () => {
    const veces: Record<string, number> = {};
    for (let semilla = 1; semilla <= 3000; semilla++) {
      const { duelos } = emparejar(equipos(5), crearAzar(semilla), { leon: true, yaConLeon: ["e1", "e2"] });
      const contraLeon = duelos.find((d) => d.b === null)?.a as string;
      veces[contraLeon] = (veces[contraLeon] ?? 0) + 1;
    }
    expect(Object.keys(veces).sort()).toEqual(["e3", "e4", "e5"]);
    for (const id of ["e3", "e4", "e5"]) {
      expect(veces[id], id).toBeGreaterThan(850);
      expect(veces[id], id).toBeLessThan(1150);
    }
  });

  it("los demás siguen emparejados entre ellos, sin repetir ni dejar a nadie fuera", () => {
    const ids = equipos(7);
    const { duelos, descansa } = emparejar(ids, crearAzar(4), { leon: true, yaConLeon: ["e7", "e3"] });
    expect(descansa).toBeNull();
    expect(duelos.filter((d) => d.b === null)).toHaveLength(1);
    expect(duelos.flatMap((d) => (d.b === null ? [d.a] : [d.a, d.b])).sort()).toEqual([...ids].sort());
  });

  it("sin nadie que ya lo haya tenido, el sorteo es el mismo que sin la lista", () => {
    for (let semilla = 1; semilla <= 20; semilla++) {
      expect(emparejar(equipos(9), crearAzar(semilla), { leon: true, yaConLeon: [] })).toEqual(
        emparejar(equipos(9), crearAzar(semilla), { leon: true }),
      );
    }
  });

  it("no modifica la lista de equipos", () => {
    const ids = equipos(6);
    emparejar(ids, crearAzar(3), { leon: true });
    expect(ids).toEqual(equipos(6));
  });

  it("casos pequeños", () => {
    expect(emparejar([], crearAzar(1), { leon: true })).toEqual({ duelos: [], descansa: null });
    expect(emparejar(["a"], crearAzar(1), { leon: true })).toEqual({
      duelos: [{ a: "a", b: null }],
      descansa: null,
    });
    expect(emparejar(["a"], crearAzar(1), { leon: false })).toEqual({ duelos: [], descansa: "a" });
  });

  it("rechaza equipos repetidos", () => {
    expect(() => emparejar(["a", "b", "a"], crearAzar(1), { leon: true })).toThrow();
  });
});

describe("calendarioTriangular (la final)", () => {
  it("con 3 equipos: todos contra todos, un combate por subronda", () => {
    expect(calendarioTriangular(["a", "b", "c"])).toEqual([
      [{ a: "a", b: "b" }],
      [{ a: "b", b: "c" }],
      [{ a: "c", b: "a" }],
    ]);
  });

  it("con 2 equipos: tres combates entre los dos, alternando el lado", () => {
    expect(calendarioTriangular(["a", "b"])).toEqual([
      [{ a: "a", b: "b" }],
      [{ a: "b", b: "a" }],
      [{ a: "a", b: "b" }],
    ]);
  });

  it("no vale para otro número de equipos", () => {
    expect(() => calendarioTriangular(["a"])).toThrow();
    expect(() => calendarioTriangular(["a", "b", "c", "d"])).toThrow();
    expect(() => calendarioTriangular(["a", "a", "b"])).toThrow();
  });
});

describe("todosContraTodos (desempates)", () => {
  it("dos empatados: un combate", () => {
    expect(todosContraTodos(["a", "b"])).toEqual([{ a: "a", b: "b" }]);
  });

  it("tres empatados: mini-triangular", () => {
    expect(todosContraTodos(["a", "b", "c"])).toEqual([
      { a: "a", b: "b" },
      { a: "a", b: "c" },
      { a: "b", b: "c" },
    ]);
  });

  it("n empatados: n·(n−1)/2 combates", () => {
    expect(todosContraTodos(equipos(5))).toHaveLength(10);
    expect(todosContraTodos(["a"])).toEqual([]);
  });
});

describe("clasificar (docs/torneo.md §3)", () => {
  const resultados: ResultadoDuelo[] = [
    { a: "a", b: "b", resultado: "a" },
    { a: "c", b: "d", resultado: "empate" },
    { a: "e", b: null, resultado: "a" }, // gana al león
    { a: "a", b: "c", resultado: "b" },
    { a: "b", b: "e", resultado: "empate" },
    { a: "d", b: null, resultado: "b" }, // pierde contra el león
  ];

  it("victoria 3, empate 1, derrota 0; el león puntúa como un combate normal", () => {
    expect(clasificar(["a", "b", "c", "d", "e"], resultados)).toEqual([
      { id: "c", puntos: 4, victorias: 1, empates: 1, derrotas: 0, combates: 2 },
      { id: "e", puntos: 4, victorias: 1, empates: 1, derrotas: 0, combates: 2 },
      { id: "a", puntos: 3, victorias: 1, empates: 0, derrotas: 1, combates: 2 },
      { id: "b", puntos: 1, victorias: 0, empates: 1, derrotas: 1, combates: 2 },
      { id: "d", puntos: 1, victorias: 0, empates: 1, derrotas: 1, combates: 2 },
    ]);
  });

  it("un equipo sin combates aparece con 0 puntos", () => {
    expect(clasificar(["a", "b", "z"], [{ a: "a", b: "b", resultado: "a" }]).at(-1)).toEqual({
      id: "z",
      puntos: 0,
      victorias: 0,
      empates: 0,
      derrotas: 0,
      combates: 0,
    });
  });

  it("a igualdad de puntos mantiene el orden en que se le pasan los equipos", () => {
    expect(clasificar(["z", "m", "a"], []).map((f) => f.id)).toEqual(["z", "m", "a"]);
  });

  it("rechaza resultados de equipos que no participan", () => {
    expect(() => clasificar(["a", "b"], [{ a: "a", b: "x", resultado: "a" }])).toThrow();
    expect(() => clasificar(["a", "a"], [])).toThrow();
  });
});

describe("cortes (quién pasa de ronda)", () => {
  const clasificacion = (puntos: Record<string, number>) =>
    Object.entries(puntos).map(([id, p]) => ({
      id,
      puntos: p,
      victorias: 0,
      empates: 0,
      derrotas: 0,
      combates: 0,
    }));

  it("sin empate en el corte, pasan los primeros", () => {
    expect(cortes(clasificacion({ a: 12, b: 9, c: 7, d: 6, e: 3, f: 0 }), 3)).toEqual({
      pasan: ["a", "b", "c"],
      desempate: null,
    });
  });

  it("un empate por encima o por debajo del corte no necesita desempate", () => {
    expect(cortes(clasificacion({ a: 9, b: 9, c: 7, d: 3, e: 3 }), 3)).toEqual({
      pasan: ["a", "b", "c"],
      desempate: null,
    });
  });

  it("dos empatados en el corte: desempate por una plaza", () => {
    expect(cortes(clasificacion({ a: 12, b: 9, c: 6, d: 6, e: 3 }), 3)).toEqual({
      pasan: ["a", "b"],
      desempate: { ids: ["c", "d"], plazas: 1 },
    });
  });

  it("tres empatados para dos plazas", () => {
    expect(cortes(clasificacion({ a: 12, b: 6, c: 6, d: 6, e: 3 }), 3)).toEqual({
      pasan: ["a"],
      desempate: { ids: ["b", "c", "d"], plazas: 2 },
    });
  });

  it("todos empatados", () => {
    expect(cortes(clasificacion({ a: 3, b: 3, c: 3, d: 3 }), 3)).toEqual({
      pasan: [],
      desempate: { ids: ["a", "b", "c", "d"], plazas: 3 },
    });
  });

  it("si hay plazas para todos, pasan todos", () => {
    expect(cortes(clasificacion({ a: 3, b: 3 }), 3)).toEqual({ pasan: ["a", "b"], desempate: null });
    expect(cortes(clasificacion({ a: 3, b: 3, c: 3 }), 3)).toEqual({ pasan: ["a", "b", "c"], desempate: null });
  });

  it("ordena por puntos aunque la clasificación venga desordenada", () => {
    expect(cortes(clasificacion({ c: 1, a: 9, b: 5 }), 2)).toEqual({ pasan: ["a", "b"], desempate: null });
  });

  it("sirve para resolver el desempate con la clasificación de la mini-liga", () => {
    // Tres empatados para dos plazas juegan entre ellos; uno gana los dos combates y los otros empatan.
    const miniLiga = clasificar(
      ["b", "c", "d"],
      [
        { a: "b", b: "c", resultado: "a" },
        { a: "b", b: "d", resultado: "a" },
        { a: "c", b: "d", resultado: "empate" },
      ],
    );
    expect(cortes(miniLiga, 2)).toEqual({ pasan: ["b"], desempate: { ids: ["c", "d"], plazas: 1 } });
  });
});

describe("gruposEmpatados (ranking de la final)", () => {
  const final = (puntos: Record<string, number>) =>
    clasificar(Object.keys(puntos), []).map((fila) => ({ ...fila, puntos: puntos[fila.id] ?? 0 }));

  it("sin empates no hay grupos", () => {
    expect(gruposEmpatados(final({ a: 6, b: 3, c: 0 }))).toEqual([]);
  });

  it("dos empatados", () => {
    expect(gruposEmpatados(final({ a: 6, b: 1, c: 1 }))).toEqual([["b", "c"]]);
    expect(gruposEmpatados(final({ a: 4, b: 4, c: 0 }))).toEqual([["a", "b"]]);
  });

  it("los tres empatados (todos con 3 puntos)", () => {
    expect(gruposEmpatados(final({ a: 3, b: 3, c: 3 }))).toEqual([["a", "b", "c"]]);
  });
});

describe("rankingFinal (docs/torneo.md §3)", () => {
  it("primero el podio de la final y después quien llegó más lejos, por puntos", () => {
    const ordenes = [
      ["c", "a", "f"], // final, ya con los desempates resueltos
      ["a", "c", "f", "b", "e"], // ronda 2, por puntos
      ["f", "a", "b", "c", "e", "d", "g", "h", "i"], // ronda 1, por puntos
    ];
    expect(rankingFinal(ordenes)).toEqual(["c", "a", "f", "b", "e", "d", "g", "h", "i"]);
  });

  it("con una sola ronda es el orden de la final", () => {
    expect(rankingFinal([["b", "a", "c"]])).toEqual(["b", "a", "c"]);
  });
});
