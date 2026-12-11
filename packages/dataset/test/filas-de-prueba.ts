// Filas limpias inventadas para los tests: cumplen el contrato del CSV
// (docs/contratos.md §1) pero NO simulan combates de verdad.
// El generador real usará @coliseo/motor.

import { crearAzar, type Accion, type Arma, type Armadura, type Azar } from "@coliseo/motor";
import type { FilaLimpia, Resultado } from "../src/columnas";

const ARMAS: Arma[] = ["espada", "lanza", "hacha", "tridente"];
const ARMADURAS: Armadura[] = ["ligera", "media", "pesada"];
const ACCIONES: Accion[] = ["atacar", "fuerte", "defender"];

function entero(azar: Azar, min: number, max: number): number {
  return min + Math.floor(azar.siguiente() * (max - min + 1));
}

interface Luchador {
  nombre: string;
  arma: Arma;
  armadura: Armadura;
  fuerza: number;
  velocidad: number;
  defensa: number;
}

function luchador(azar: Azar, nombre: string): Luchador {
  return {
    nombre,
    arma: azar.elegir(ARMAS),
    armadura: azar.elegir(ARMADURAS),
    fuerza: entero(azar, 2, 25),
    velocidad: entero(azar, 2, 25),
    defensa: entero(azar, 0, 25),
  };
}

export function filasDePrueba(nCombates: number, semilla = 1): FilaLimpia[] {
  const azar = crearAzar(semilla);
  const filas: FilaLimpia[] = [];

  for (let id = 1; id <= nCombates; id++) {
    const esLeon = azar.siguiente() < 0.1;
    const a = luchador(azar, `Gladiador${id}A`);
    const b = luchador(azar, `Gladiador${id}B`);
    const turnos = entero(azar, 10, 30);
    const r = azar.siguiente();
    const resultadoA: Resultado = r < 0.48 ? "victoria" : r < 0.96 ? "derrota" : "empate";
    const resultadoB: Resultado =
      resultadoA === "victoria" ? "derrota" : resultadoA === "derrota" ? "victoria" : "empate";

    const accionesA: Accion[] = [];
    const accionesB: Accion[] = [];
    let vidaA = 100;
    let vidaB = 100;

    for (let t = 1; t <= turnos; t++) {
      const accA = azar.elegir(ACCIONES);
      const accB = azar.elegir(ACCIONES);
      const ult = (lista: Accion[], k: number): Accion | "ninguna" => lista[lista.length - k] ?? "ninguna";

      filas.push({
        id_combate: id, turno: t, arena: "Capua", fecha: "2026-03-15", gladiador: a.nombre,
        mi_arma: a.arma, mi_armadura: a.armadura,
        mi_fuerza: a.fuerza, mi_velocidad: a.velocidad, mi_defensa: a.defensa, mi_vida_pct: vidaA,
        rival_arma: esLeon ? "ninguna" : b.arma, rival_armadura: esLeon ? "ninguna" : b.armadura,
        rival_fuerza: esLeon ? 12 : b.fuerza, rival_velocidad: esLeon ? 10 : b.velocidad,
        rival_defensa: esLeon ? 6 : b.defensa, rival_vida_pct: vidaB, rival_es_leon: esLeon ? 1 : 0,
        rival_ult_1: ult(accionesB, 1), rival_ult_2: ult(accionesB, 2), rival_ult_3: ult(accionesB, 3),
        mi_ult_1: ult(accionesA, 1), mi_ult_2: ult(accionesA, 2),
        mi_accion: accA, accion_rival: accB, resultado_combate: resultadoA,
      });

      if (!esLeon) {
        filas.push({
          id_combate: id, turno: t, arena: "Capua", fecha: "2026-03-15", gladiador: b.nombre,
          mi_arma: b.arma, mi_armadura: b.armadura,
          mi_fuerza: b.fuerza, mi_velocidad: b.velocidad, mi_defensa: b.defensa, mi_vida_pct: vidaB,
          rival_arma: a.arma, rival_armadura: a.armadura,
          rival_fuerza: a.fuerza, rival_velocidad: a.velocidad, rival_defensa: a.defensa,
          rival_vida_pct: vidaA, rival_es_leon: 0,
          rival_ult_1: ult(accionesA, 1), rival_ult_2: ult(accionesA, 2), rival_ult_3: ult(accionesA, 3),
          mi_ult_1: ult(accionesB, 1), mi_ult_2: ult(accionesB, 2),
          mi_accion: accB, accion_rival: accA, resultado_combate: resultadoB,
        });
      }

      accionesA.push(accA);
      accionesB.push(accB);
      vidaA = Math.max(0, Math.round((vidaA - azar.siguiente() * 6) * 10) / 10);
      vidaB = Math.max(0, Math.round((vidaB - azar.siguiente() * 6) * 10) / 10);
    }
  }
  return filas;
}
