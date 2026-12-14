/**
 * Equilibrio del sparring (docs/motor.md §5): con modelos entrenados como en el notebook,
 * los bots van de más fácil a más difícil, y tener un modelo es mejor que jugar al azar.
 *
 * Los modelos de `equilibrio/` y el del bot difícil los genera `notebook/generar_referencia.py`.
 * Si este test falla después de cambiar las reglas o los bots, hay que volver a medir el
 * equilibrio y ajustar `SPARRING` en `reglas.ts`.
 */
import {
  crearAzar,
  decisorDeModelo,
  gladiadorDeBot,
  simularCombate,
  type Arma,
  type Armadura,
  type Bot,
  type Decisor,
  type ModeloJson,
  type Puntos,
} from "@coliseo/motor";
import { describe, expect, it } from "vitest";
import alumnoArbol from "./equilibrio/alumno-arbol.json";
import alumnoBosque from "./equilibrio/alumno-bosque.json";
import { modeloDeReferencia } from "./modelo-de-referencia";

const ARMAS: Arma[] = ["espada", "lanza", "hacha", "tridente"];
const ARMADURAS: Armadura[] = ["ligera", "media", "pesada"];
/** Los repartos de los 5 puntos de la forja que se prueban. */
const REPARTOS: Puntos[] = [
  { fuerza: 2, velocidad: 2, defensa: 1 },
  { fuerza: 5, velocidad: 0, defensa: 0 },
  { fuerza: 0, velocidad: 5, defensa: 0 },
  { fuerza: 1, velocidad: 1, defensa: 3 },
];
const SEMILLAS = 3;

/** Un gladiador que elige cada acción al azar. */
function alAzar(semilla: number): Decisor {
  const azar = crearAzar(semilla);
  return () => ({ atacar: azar.siguiente(), fuerte: azar.siguiente(), defender: azar.siguiente() });
}

/** Fracción de combates que gana contra el bot, con cada arma, armadura y reparto. */
function victorias(decisor: (semilla: number) => Decisor, bot: Bot): number {
  let ganados = 0;
  let total = 0;
  for (const arma of ARMAS) {
    for (const armadura of ARMADURAS) {
      for (const puntos of REPARTOS) {
        for (let semilla = 1; semilla <= SEMILLAS; semilla++) {
          const alumno = { id: "alumno", nombre: "Alumno", arma, armadura, puntos, decisor: decisor(semilla) };
          const rival = gladiadorDeBot(bot, modeloDeReferencia());
          if (simularCombate(alumno, rival, { semilla }).resultado === "a") ganados++;
          total++;
        }
      }
    }
  }
  return ganados / total;
}

const MODELOS = [alumnoArbol, alumnoBosque, modeloDeReferencia()] as ModeloJson[];

/** Media de los tres modelos de alumno. */
function conModelo(bot: Bot): number {
  const tasas = MODELOS.map((modelo) => victorias(() => decisorDeModelo(modelo), bot));
  return tasas.reduce((a, b) => a + b) / tasas.length;
}

describe("equilibrio del sparring", () => {
  const tasas = {
    facil: { modelo: conModelo("facil"), azar: victorias(alAzar, "facil") },
    medio: { modelo: conModelo("medio"), azar: victorias(alAzar, "medio") },
    dificil: { modelo: conModelo("dificil"), azar: victorias(alAzar, "dificil") },
  };

  // Con estos modelos y semillas: fácil 100 %, medio 97 % y difícil 29 % (al azar: 68 %, 34 % y 6 %).
  // Con más modelos de alumno, el medio baja al 76 % y el difícil queda en un 36 % (docs/motor.md §5).
  it("con un modelo, los bots van de más fácil a más difícil", () => {
    expect(tasas.facil.modelo).toBeGreaterThanOrEqual(tasas.medio.modelo);
    expect(tasas.medio.modelo).toBeGreaterThan(tasas.dificil.modelo + 0.3);
  });

  it("al fácil se le gana casi siempre, al medio la mayoría de las veces y al difícil a veces", () => {
    expect(tasas.facil.modelo).toBeGreaterThan(0.85);
    expect(tasas.medio.modelo).toBeGreaterThan(0.5);
    expect(tasas.dificil.modelo).toBeGreaterThan(0.15);
  });

  it("contra todos los bots, tener un modelo es mejor que jugar al azar", () => {
    for (const bot of ["facil", "medio", "dificil"] as const) {
      expect(tasas[bot].modelo, bot).toBeGreaterThan(tasas[bot].azar + 0.1);
    }
  });
});
