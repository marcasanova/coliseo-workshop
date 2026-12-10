import { describe, expect, it } from "vitest";
import { COLUMNAS, construirEntradas, simularCombate, type Decisor, type VistaTurno } from "../src/index";
import { gladiador, leonDePrueba, seguro } from "./ayudas";

// Las 46 columnas de docs/contratos.md §2, escritas a mano para detectar cualquier cambio.
const COLUMNAS_DEL_CONTRATO = [
  "mi_fuerza",
  "mi_velocidad",
  "mi_defensa",
  "mi_vida_pct",
  "rival_fuerza",
  "rival_velocidad",
  "rival_defensa",
  "rival_vida_pct",
  "turno",
  "rival_es_leon",
  "mi_arma_espada",
  "mi_arma_lanza",
  "mi_arma_hacha",
  "mi_arma_tridente",
  "mi_armadura_ligera",
  "mi_armadura_media",
  "mi_armadura_pesada",
  "rival_arma_espada",
  "rival_arma_lanza",
  "rival_arma_hacha",
  "rival_arma_tridente",
  "rival_arma_ninguna",
  "rival_armadura_ligera",
  "rival_armadura_media",
  "rival_armadura_pesada",
  "rival_armadura_ninguna",
  "rival_ult_1_atacar",
  "rival_ult_1_fuerte",
  "rival_ult_1_defender",
  "rival_ult_1_ninguna",
  "rival_ult_2_atacar",
  "rival_ult_2_fuerte",
  "rival_ult_2_defender",
  "rival_ult_2_ninguna",
  "rival_ult_3_atacar",
  "rival_ult_3_fuerte",
  "rival_ult_3_defender",
  "rival_ult_3_ninguna",
  "mi_ult_1_atacar",
  "mi_ult_1_fuerte",
  "mi_ult_1_defender",
  "mi_ult_1_ninguna",
  "mi_ult_2_atacar",
  "mi_ult_2_fuerte",
  "mi_ult_2_defender",
  "mi_ult_2_ninguna",
];

const VISTA: VistaTurno = {
  turno: 7,
  yo: {
    arma: "hacha",
    armadura: "ligera",
    stats: { fuerza: 17, velocidad: 13, defensa: 3 },
    vidaPct: 62.5,
    esLeon: false,
    ultimas: ["fuerte", "atacar", "atacar", "defender"],
  },
  rival: {
    arma: "tridente",
    armadura: "pesada",
    stats: { fuerza: 8, velocidad: 4, defensa: 18 },
    vidaPct: 40,
    esLeon: false,
    ultimas: ["defender", "defender", "atacar", "fuerte", "atacar"],
  },
};

/** Convierte el vector en un objeto columna → valor, para leer mejor los tests. */
function porColumna(vista: VistaTurno): Record<string, number> {
  const entradas = construirEntradas(vista);
  return Object.fromEntries(COLUMNAS.map((columna, i) => [columna, entradas[i] ?? Number.NaN]));
}

/** Columnas con valor 1 cuyo nombre empieza por el prefijo. */
function activas(vista: VistaTurno, prefijo: string): string[] {
  return Object.entries(porColumna(vista))
    .filter(([columna, valor]) => columna.startsWith(prefijo) && valor === 1)
    .map(([columna]) => columna);
}

describe("COLUMNAS (docs/contratos.md §2)", () => {
  it("son las 46 del contrato, en el mismo orden", () => {
    expect(COLUMNAS).toEqual(COLUMNAS_DEL_CONTRATO);
    expect(COLUMNAS).toHaveLength(46);
  });
});

describe("construirEntradas", () => {
  it("devuelve 46 números", () => {
    const entradas = construirEntradas(VISTA);
    expect(entradas).toHaveLength(46);
    expect(entradas.every((valor) => Number.isFinite(valor))).toBe(true);
  });

  it("vector completo de una situación", () => {
    // prettier-ignore
    expect(construirEntradas(VISTA)).toEqual([
      17, 13, 3, 62.5,   // mis stats y mi vida
      8, 4, 18, 40,      // stats y vida del rival
      7, 0,              // turno, rival_es_leon
      0, 0, 1, 0,        // mi_arma: hacha
      1, 0, 0,           // mi_armadura: ligera
      0, 0, 0, 1, 0,     // rival_arma: tridente
      0, 0, 1, 0,        // rival_armadura: pesada
      0, 0, 1, 0,        // rival_ult_1: defender
      0, 0, 1, 0,        // rival_ult_2: defender
      1, 0, 0, 0,        // rival_ult_3: atacar
      0, 1, 0, 0,        // mi_ult_1: fuerte
      1, 0, 0, 0,        // mi_ult_2: atacar
    ]);
  });

  it("las columnas numéricas van tal cual", () => {
    expect(porColumna(VISTA)).toMatchObject({
      mi_fuerza: 17,
      mi_velocidad: 13,
      mi_defensa: 3,
      mi_vida_pct: 62.5,
      rival_fuerza: 8,
      rival_velocidad: 4,
      rival_defensa: 18,
      rival_vida_pct: 40,
      turno: 7,
      rival_es_leon: 0,
    });
  });

  it("cada grupo one-hot tiene exactamente un 1", () => {
    const grupos = [
      "mi_arma_",
      "mi_armadura_",
      "rival_arma_",
      "rival_armadura_",
      "rival_ult_1_",
      "rival_ult_2_",
      "rival_ult_3_",
      "mi_ult_1_",
      "mi_ult_2_",
    ];
    for (const grupo of grupos) {
      expect(activas(VISTA, grupo), grupo).toHaveLength(1);
    }
  });

  it("en el turno 1 todas las últimas acciones son «ninguna»", () => {
    const primera: VistaTurno = {
      turno: 1,
      yo: { ...VISTA.yo, ultimas: [] },
      rival: { ...VISTA.rival, ultimas: [] },
    };
    expect(activas(primera, "rival_ult_")).toEqual([
      "rival_ult_1_ninguna",
      "rival_ult_2_ninguna",
      "rival_ult_3_ninguna",
    ]);
    expect(activas(primera, "mi_ult_")).toEqual(["mi_ult_1_ninguna", "mi_ult_2_ninguna"]);
  });

  it("en el turno 2 solo hay una acción anterior", () => {
    const segunda: VistaTurno = {
      turno: 2,
      yo: { ...VISTA.yo, ultimas: ["defender"] },
      rival: { ...VISTA.rival, ultimas: ["fuerte"] },
    };
    expect(activas(segunda, "rival_ult_")).toEqual([
      "rival_ult_1_fuerte",
      "rival_ult_2_ninguna",
      "rival_ult_3_ninguna",
    ]);
    expect(activas(segunda, "mi_ult_")).toEqual(["mi_ult_1_defender", "mi_ult_2_ninguna"]);
  });

  it("contra el león: rival_es_leon = 1 y arma y armadura «ninguna»", () => {
    const contraLeon: VistaTurno = {
      ...VISTA,
      rival: {
        arma: null,
        armadura: null,
        stats: { fuerza: 12, velocidad: 10, defensa: 6 },
        vidaPct: 100,
        esLeon: true,
        ultimas: ["atacar"],
      },
    };
    expect(porColumna(contraLeon)).toMatchObject({
      rival_es_leon: 1,
      rival_fuerza: 12,
      rival_velocidad: 10,
      rival_defensa: 6,
    });
    expect(activas(contraLeon, "rival_arma")).toEqual(["rival_arma_ninguna", "rival_armadura_ninguna"]);
  });

  it("no admite que el propio gladiador vaya sin arma o armadura", () => {
    const sinArma: VistaTurno = { ...VISTA, yo: { ...VISTA.yo, arma: null } };
    expect(() => construirEntradas(sinArma)).toThrow();
  });

  it("funciona con las vistas reales de un combate", () => {
    const vectores: number[][] = [];
    const apunta: Decisor = (vista) => {
      vectores.push(construirEntradas(vista));
      return seguro("atacar");
    };
    simularCombate(gladiador({ decisor: apunta }), leonDePrueba(), { semilla: 8, maxTurnos: 5 });
    expect(vectores).toHaveLength(5);
    expect(vectores.map((v) => v[COLUMNAS.indexOf("turno")])).toEqual([1, 2, 3, 4, 5]);
    expect(vectores.every((v) => v[COLUMNAS.indexOf("rival_es_leon")] === 1)).toBe(true);
    expect(vectores[1]?.[COLUMNAS.indexOf("mi_ult_1_atacar")]).toBe(1);
  });
});
