/**
 * Vectores dorados: combates con semilla fija cuyo registro completo se compara,
 * turno a turno, con el guardado en `test/dorados/`.
 *
 * Si uno falla sin haber tocado las reglas a propósito, se ha roto el determinismo
 * o ha cambiado una regla sin querer. Si el cambio es intencionado (por ejemplo,
 * un valor de reglas.ts), se regeneran con `pnpm --filter @coliseo/motor test -u`.
 * Las armas, el límite de turnos y el daño del león del dataset van aparte (REGLAS_DEL_DATASET):
 * cambiarlos en el juego no cambia el CSV. Cualquier otra regla (daños, fatiga, furia…) sí lo cambia:
 * entonces hay que volver a generar el dataset y avisar a Jordi.
 */
import { describe, expect, it } from "vitest";
import {
  botFacil,
  leon,
  personalidad,
  simularCombate,
  type Gladiador,
  type OpcionesCombate,
} from "../src/index";
import { gladiador, leonDePrueba } from "./ayudas";

const CASOS: Array<{ nombre: string; a: Gladiador; b: Gladiador; opciones: OpcionesCombate }> = [
  {
    nombre: "agresivo-contra-bruto",
    a: gladiador({ arma: "lanza", armadura: "ligera", decisor: personalidad("agresivo") }),
    b: gladiador({ arma: "hacha", armadura: "pesada", decisor: personalidad("bruto") }),
    opciones: { semilla: 1 },
  },
  {
    nombre: "prudente-contra-calculador",
    a: gladiador({
      arma: "tridente",
      armadura: "media",
      puntos: { fuerza: 0, velocidad: 1, defensa: 4 },
      decisor: personalidad("prudente"),
    }),
    b: gladiador({
      arma: "espada",
      armadura: "media",
      puntos: { fuerza: 2, velocidad: 2, defensa: 1 },
      decisor: personalidad("calculador"),
    }),
    opciones: { semilla: 2 },
  },
  {
    nombre: "imprevisibles",
    a: gladiador({ arma: "espada", armadura: "pesada", decisor: personalidad("imprevisible") }),
    b: gladiador({ arma: "tridente", armadura: "ligera", decisor: personalidad("imprevisible") }),
    opciones: { semilla: 3 },
  },
  {
    nombre: "contra-el-leon",
    a: gladiador({
      arma: "lanza",
      armadura: "pesada",
      puntos: { fuerza: 0, velocidad: 2, defensa: 3 },
      decisor: personalidad("calculador"),
    }),
    b: leonDePrueba(leon()),
    opciones: { semilla: 4 },
  },
  {
    nombre: "desempate-a-media-vida",
    a: gladiador({ arma: "hacha", armadura: "ligera", decisor: personalidad("bruto") }),
    b: gladiador({ arma: "lanza", armadura: "media", decisor: personalidad("prudente") }),
    opciones: { semilla: 5, vidaInicial: 100 },
  },
  {
    nombre: "bot-facil-contra-calculador",
    a: gladiador({
      arma: "espada",
      armadura: "ligera",
      puntos: { fuerza: 5, velocidad: 3, defensa: 3 },
      decisor: botFacil(),
    }),
    b: gladiador({
      arma: "tridente",
      armadura: "pesada",
      puntos: { fuerza: 1, velocidad: 4, defensa: 6 },
      decisor: personalidad("calculador"),
    }),
    opciones: { semilla: 6 },
  },
];

describe("vectores dorados", () => {
  it.each(CASOS)("$nombre", async ({ nombre, a, b, opciones }) => {
    const registro = simularCombate(a, b, opciones);
    await expect(JSON.stringify(registro, null, 2) + "\n").toMatchFileSnapshot(
      `./dorados/${nombre}.json`,
    );
  });

  it("el resumen de cada combate no cambia", () => {
    const resumen = CASOS.map(({ nombre, a, b, opciones }) => {
      const { resultado, motivo, turnos } = simularCombate(a, b, opciones);
      const fin = turnos.at(-1);
      return `${nombre}: ${resultado} por ${motivo} en ${turnos.length} turnos (${fin?.a.vida} a ${fin?.b.vida})`;
    });
    expect(resumen).toMatchInlineSnapshot(`
      [
        "agresivo-contra-bruto: a por ko en 25 turnos (96 a 0)",
        "prudente-contra-calculador: a por ko en 41 turnos (33 a 0)",
        "imprevisibles: b por ko en 30 turnos (0 a 63)",
        "contra-el-leon: b por ko en 15 turnos (0 a 154)",
        "desempate-a-media-vida: b por ko en 16 turnos (0 a 13)",
        "bot-facil-contra-calculador: b por ko en 18 turnos (0 a 149)",
      ]
    `);
  });
});
