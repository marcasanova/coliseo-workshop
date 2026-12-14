import { describe, expect, it } from "vitest";
import {
  BOTS,
  COLUMNAS,
  esBot,
  gladiadorDeBot,
  jugadasAcertadas,
  PUNTOS_EXTRA_POR_RONDA,
  PUNTOS_LIBRES,
  resumenDe,
  simularCombate,
  SPARRING,
  statsDeGladiador,
  validarEquipamiento,
  type ModeloJson,
} from "../src/index";
import { accionDe, azarFijo, gladiador, guion, siempre, vista } from "./ayudas";

/** Modelo mínimo: una sola hoja que siempre dice Defender. */
const siempreDefiende: ModeloJson = {
  formato: "coliseo-modelo/1",
  nombre: "muro",
  algoritmo: "arbol",
  columnas: [...COLUMNAS],
  clases: ["atacar", "fuerte", "defender"],
  arboles: [{ feature: [-1], umbral: [0], izq: [-1], der: [-1], valor: [[0, 0, 1]] }],
  boosting: null,
};

describe("bots de sparring", () => {
  it("son cuatro: fácil, medio, difícil y el león", () => {
    expect(BOTS).toEqual(["facil", "medio", "dificil", "leon"]);
    expect(esBot("medio")).toBe(true);
    for (const otro of ["imposible", "", null, undefined, 3]) {
      expect(esBot(otro)).toBe(false);
    }
  });

  it("los tres bots gladiadores llevan un equipamiento válido: 5, 8 y 11 puntos, como en cada ronda", () => {
    // El fácil acaba de forjar, el medio ha pasado la ronda 1 y el difícil es un finalista.
    const rondasPasadas = { facil: 0, medio: 1, dificil: 2 } as const;
    for (const bot of ["facil", "medio", "dificil"] as const) {
      const total = PUNTOS_LIBRES + rondasPasadas[bot] * PUNTOS_EXTRA_POR_RONDA;
      expect(validarEquipamiento(SPARRING[bot], total).ok, bot).toBe(true);
      const { arma, armadura, puntos } = gladiadorDeBot(bot, siempreDefiende);
      expect({ arma, armadura, puntos }).toEqual(SPARRING[bot]);
    }
  });

  it("el fácil es el Agresivo sin ruido: ataca siempre", () => {
    const { decisor } = gladiadorDeBot("facil");
    // Con un azar que haría saltar cualquier ruido, sigue atacando.
    expect(accionDe(decisor(vista(), azarFijo(0)))).toBe("atacar");
  });

  it("el medio es el Prudente: ataca, pero se cubre con poca vida o tras recibir un Fuerte", () => {
    // Con un azar que no hace saltar el ruido.
    const { decisor } = gladiadorDeBot("medio");
    expect(accionDe(decisor(vista({ turno: 2 }), azarFijo(0.99)))).toBe("atacar");
    expect(accionDe(decisor(vista({ turno: 2, yo: { vidaPct: 40 } }), azarFijo(0.99)))).toBe("defender");
    const trasUnFuerte = vista({ turno: 2, rival: { ultimas: ["fuerte"] } });
    expect(accionDe(decisor(trasUnFuerte, azarFijo(0.99)))).toBe("defender");
  });

  it("el difícil juega con el modelo de referencia que se le pasa", () => {
    const { decisor } = gladiadorDeBot("dificil", siempreDefiende);
    expect(decisor(vista(), azarFijo())).toEqual({ atacar: 0, fuerte: 0, defender: 1 });
  });

  it("el difícil sin modelo de referencia no se puede crear", () => {
    expect(() => gladiadorDeBot("dificil")).toThrow("modelo de referencia");
  });

  it("el león no lleva arma ni armadura y tiene sus propios stats", () => {
    const leon = gladiadorDeBot("leon");
    expect(leon).toMatchObject({ arma: null, armadura: null, esLeon: true });
    expect(statsDeGladiador(leon)).toEqual({ fuerza: 12, velocidad: 10, defensa: 6 });
  });

  it("cada bot tiene un identificador distinto", () => {
    const ids = BOTS.map((bot) => gladiadorDeBot(bot, siempreDefiende).id);
    expect(new Set(ids).size).toBe(4);
  });
});

describe("jugadasAcertadas", () => {
  // Acierta quien hace justo lo que gana a la acción del rival en ese turno:
  // Defender gana a Atacar, Atacar a Fuerte y Fuerte a Defender.
  const combate = (accionesA: Parameters<typeof guion>[0], accionesB: Parameters<typeof guion>[0]) =>
    simularCombate(gladiador({ decisor: guion(accionesA) }), gladiador({ decisor: guion(accionesB) }), {
      semilla: 1,
      maxTurnos: accionesA.length,
    });

  it("cuenta los turnos en que la acción gana a la del rival", () => {
    const registro = combate(["defender", "atacar", "fuerte"], ["atacar", "fuerte", "defender"]);
    expect(jugadasAcertadas(registro, "a")).toBe(3);
    expect(jugadasAcertadas(registro, "b")).toBe(0);
  });

  it("hacer lo mismo que el rival no es acertar", () => {
    const registro = combate(["atacar", "fuerte", "defender"], ["atacar", "fuerte", "defender"]);
    expect(jugadasAcertadas(registro, "a")).toBe(0);
    expect(jugadasAcertadas(registro, "b")).toBe(0);
  });

  it("cuenta la acción ejecutada, no la que el modelo quería y la fatiga impidió", () => {
    // A quiere Fuerte siempre; el segundo turno no puede repetirlo y ataca.
    const registro = simularCombate(
      gladiador({ decisor: () => ({ atacar: 0.3, fuerte: 0.6, defender: 0.1 }) }),
      gladiador({ decisor: guion(["defender", "fuerte"]) }),
      { semilla: 1, maxTurnos: 2 },
    );
    expect(registro.turnos.map((turno) => turno.a.accion)).toEqual(["fuerte", "atacar"]);
    expect(jugadasAcertadas(registro, "a")).toBe(2);
  });
});

describe("resumenDe", () => {
  it("cuenta el combate desde el lado que se pide", () => {
    // B no hace daño: se defiende siempre de alguien que usa el Fuerte cuando puede.
    const registro = simularCombate(
      gladiador({ arma: "hacha", decisor: guion(["fuerte", "atacar"]) }),
      gladiador({ decisor: siempre("defender") }),
      { semilla: 7 },
    );
    expect(registro.resultado).toBe("a");
    const ultimo = registro.turnos[registro.turnos.length - 1];

    expect(resumenDe(registro, "a")).toEqual({
      resultado: "victoria",
      vidaFinal: ultimo?.a.vida,
      turnos: registro.turnos.length,
      aciertos: jugadasAcertadas(registro, "a"),
    });
    expect(resumenDe(registro, "b")).toMatchObject({ resultado: "derrota", vidaFinal: 0 });
  });

  it("un empate es empate para los dos", () => {
    // Un empate real depende del azar del golpe: aquí basta con un registro que acabe en empate.
    const registro = {
      ...simularCombate(gladiador(), gladiador(), { semilla: 3, maxTurnos: 4 }),
      resultado: "empate" as const,
    };
    expect(resumenDe(registro, "a").resultado).toBe("empate");
    expect(resumenDe(registro, "b").resultado).toBe("empate");
  });
});
