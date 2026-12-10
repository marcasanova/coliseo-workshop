import { describe, expect, it } from "vitest";
import {
  botDificil,
  COLUMNAS,
  decisorDeModelo,
  simularCombate,
  type ModeloJson,
} from "../src/index";
import { azarFijo, gladiador, leonDePrueba, siempre, vista } from "./ayudas";

/**
 * Modelo de un árbol que lee la última acción del rival:
 *   rival_ult_1_atacar = 1 → defender · rival_ult_1_fuerte = 1 → atacar · si no → fuerte
 */
const CONTRAATACA: ModeloJson = {
  formato: "coliseo-modelo/1",
  nombre: "contraataca",
  algoritmo: "arbol",
  columnas: [...COLUMNAS],
  clases: ["atacar", "fuerte", "defender"],
  arboles: [
    {
      feature: [COLUMNAS.indexOf("rival_ult_1_atacar"), COLUMNAS.indexOf("rival_ult_1_fuerte"), -1, -1, -1],
      umbral: [0.5, 0.5, 0, 0, 0],
      izq: [1, 3, -1, -1, -1],
      der: [2, 4, -1, -1, -1],
      valor: [
        [0.3, 0.4, 0.3],
        [0.5, 0.5, 0],
        [0.1, 0.1, 0.8],
        [0.2, 0.7, 0.1],
        [0.9, 0.1, 0],
      ],
    },
  ],
  boosting: null,
};

describe("decisorDeModelo", () => {
  const decisor = decisorDeModelo(CONTRAATACA);

  it("devuelve las probabilidades del modelo para lo que ve el gladiador", () => {
    expect(decisor(vista(), azarFijo())).toEqual({ atacar: 0.2, fuerte: 0.7, defender: 0.1 });
    expect(decisor(vista({ rival: { ultimas: ["atacar"] } }), azarFijo())).toEqual({
      atacar: 0.1,
      fuerte: 0.1,
      defender: 0.8,
    });
    expect(decisor(vista({ rival: { ultimas: ["fuerte", "atacar"] } }), azarFijo())).toEqual({
      atacar: 0.9,
      fuerte: 0.1,
      defender: 0,
    });
  });

  it("no gasta azar: un modelo siempre decide lo mismo ante la misma situación", () => {
    const azar = azarFijo();
    decisor(vista(), azar);
    expect(azar.llamadas).toBe(0);
  });

  it("rechaza un modelo que no es válido", () => {
    expect(() => decisorDeModelo({ ...CONTRAATACA, columnas: ["otra"] })).toThrow("columnas");
  });

  it("en un combate, el registro lleva las probabilidades del modelo", () => {
    const registro = simularCombate(
      gladiador({ decisor }),
      gladiador({ decisor: siempre("atacar") }),
      { semilla: 1, maxTurnos: 4 },
    );
    // Turno 1: sin acciones anteriores, Fuerte. Después el rival siempre ataca: Defender, Defender y,
    // como el tercero seguido está prohibido, la siguiente más probable (empate: Atacar).
    expect(registro.turnos.map((t) => t.a.accion)).toEqual(["fuerte", "defender", "defender", "atacar"]);
    expect(registro.turnos[3]?.a.probabilidades).toEqual({ atacar: 0.1, fuerte: 0.1, defender: 0.8 });
  });

  it("funciona contra el león", () => {
    const registro = simularCombate(gladiador({ decisor }), leonDePrueba(), { semilla: 2 });
    expect(registro.turnos.length).toBeGreaterThan(1);
  });
});

describe("botDificil", () => {
  it("juega con el modelo de referencia que se le pasa", () => {
    const bot = botDificil(CONTRAATACA);
    expect(bot(vista({ rival: { ultimas: ["atacar"] } }), azarFijo())).toEqual({
      atacar: 0.1,
      fuerte: 0.1,
      defender: 0.8,
    });
  });
});
