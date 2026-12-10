import { describe, expect, it } from "vitest";
import {
  COLUMNAS,
  construirEntradas,
  entradasDeFila,
  notaEnTest,
  type FilaDataset,
  type ModeloJson,
} from "../src/index";
import { vista } from "./ayudas";

/** Una fila limpia del CSV (docs/contratos.md §1), con todo como texto, como sale de leer el archivo. */
function fila(cambios: FilaDataset = {}): FilaDataset {
  return {
    id_combate: "12",
    turno: "7",
    arena: "Roma",
    fecha: "0079-08-24",
    gladiador: "Flamma",
    mi_arma: "hacha",
    mi_armadura: "ligera",
    mi_fuerza: "17",
    mi_velocidad: "13",
    mi_defensa: "3",
    mi_vida_pct: "62.5",
    rival_arma: "tridente",
    rival_armadura: "pesada",
    rival_fuerza: "8",
    rival_velocidad: "4",
    rival_defensa: "18",
    rival_vida_pct: "40",
    rival_es_leon: "0",
    rival_ult_1: "defender",
    rival_ult_2: "defender",
    rival_ult_3: "atacar",
    mi_ult_1: "fuerte",
    mi_ult_2: "atacar",
    mi_accion: "atacar",
    accion_rival: "fuerte",
    resultado_combate: "victoria",
    ...cambios,
  };
}

/** Modelo que lee la última acción del rival: atacar → defender · fuerte → atacar · si no → fuerte. */
const CONTRAATACA: ModeloJson = {
  formato: "coliseo-modelo/1",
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
        [0, 0, 1],
        [0, 1, 0],
        [1, 0, 0],
      ],
    },
  ],
};

describe("entradasDeFila", () => {
  it("da el mismo vector que construirEntradas para la misma situación", () => {
    const situacion = vista({
      turno: 7,
      yo: {
        arma: "hacha",
        armadura: "ligera",
        stats: { fuerza: 17, velocidad: 13, defensa: 3 },
        vidaPct: 62.5,
        ultimas: ["fuerte", "atacar"],
      },
      rival: {
        arma: "tridente",
        armadura: "pesada",
        stats: { fuerza: 8, velocidad: 4, defensa: 18 },
        vidaPct: 40,
        ultimas: ["defender", "defender", "atacar"],
      },
    });
    expect(entradasDeFila(fila())).toEqual(construirEntradas(situacion));
  });

  it("acepta los valores como texto o como número", () => {
    const comoNumeros = fila({ turno: 7, mi_fuerza: 17, mi_vida_pct: 62.5, rival_es_leon: 0 });
    expect(entradasDeFila(comoNumeros)).toEqual(entradasDeFila(fila()));
  });

  it("entiende «ninguna» en el equipo del león y en las últimas acciones", () => {
    const contraLeon = fila({
      turno: "1",
      rival_arma: "ninguna",
      rival_armadura: "ninguna",
      rival_es_leon: "1",
      rival_ult_1: "ninguna",
      rival_ult_2: "ninguna",
      rival_ult_3: "ninguna",
      mi_ult_1: "ninguna",
      mi_ult_2: "ninguna",
    });
    const x = entradasDeFila(contraLeon);
    for (const columna of [
      "rival_es_leon",
      "rival_arma_ninguna",
      "rival_armadura_ninguna",
      "rival_ult_3_ninguna",
      "mi_ult_2_ninguna",
    ]) {
      expect(x[COLUMNAS.indexOf(columna)], columna).toBe(1);
    }
  });

  it("no usa las columnas que no son entradas del modelo", () => {
    const otra = fila({ arena: "Capua", gladiador: "Otro", mi_accion: "defender", resultado_combate: "derrota" });
    expect(entradasDeFila(otra)).toEqual(entradasDeFila(fila()));
  });

  it("rechaza filas sin limpiar, diciendo qué columna falla", () => {
    expect(() => entradasDeFila(fila({ mi_arma: "Hacha " }))).toThrow("mi_arma");
    expect(() => entradasDeFila(fila({ rival_ult_2: "" }))).toThrow("rival_ult_2");
    expect(() => entradasDeFila(fila({ mi_vida_pct: "" }))).toThrow("mi_vida_pct");
    expect(() => entradasDeFila(fila({ rival_velocidad: "rápido" }))).toThrow("rival_velocidad");
    expect(() => entradasDeFila(fila({ mi_armadura: "ninguna" }))).toThrow("mi_armadura");
    const sinTurno = fila();
    delete sinTurno.turno;
    expect(() => entradasDeFila(sinTurno)).toThrow("turno");
  });
});

describe("notaEnTest (docs/logica-del-juego.md §5.3)", () => {
  it("un acierto es predecir la acción que contrarresta lo que hizo el rival", () => {
    const filas = [
      // El rival repite Atacar: el modelo dice Defender, que es lo que gana. Acierto.
      fila({ rival_ult_1: "atacar", accion_rival: "atacar" }),
      // El rival venía de Fuerte y hace Defender: el modelo dice Atacar, pero ganaba Fuerte. Fallo.
      fila({ rival_ult_1: "fuerte", accion_rival: "defender" }),
      // El rival venía de Defender y repite: el modelo dice Fuerte. Acierto.
      fila({ rival_ult_1: "defender", accion_rival: "defender" }),
      // Sin acciones anteriores el modelo dice Fuerte, y el rival defiende. Acierto.
      fila({ rival_ult_1: "ninguna", accion_rival: "defender" }),
    ];
    expect(notaEnTest(CONTRAATACA, filas)).toEqual({ aciertos: 3, total: 4, acierto: 0.75 });
  });

  it("sin filas, la nota es 0", () => {
    expect(notaEnTest(CONTRAATACA, [])).toEqual({ aciertos: 0, total: 0, acierto: 0 });
  });

  it("rechaza filas sin la acción del rival", () => {
    expect(() => notaEnTest(CONTRAATACA, [fila({ accion_rival: "" })])).toThrow("accion_rival");
    expect(() => notaEnTest(CONTRAATACA, [fila({ accion_rival: "Atacar" })])).toThrow("accion_rival");
  });
});
