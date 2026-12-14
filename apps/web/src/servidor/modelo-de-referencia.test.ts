import { construirEntradas, predecir, validarModelo, type Accion, type VistaTurno } from "@coliseo/motor";
import { describe, expect, it } from "vitest";
import { modeloDeReferencia } from "./modelo-de-referencia";

const lado = {
  arma: "espada" as const,
  armadura: "media" as const,
  stats: { fuerza: 12, velocidad: 13, defensa: 9 },
  vidaPct: 100,
  esLeon: false,
  ultimas: [] as Accion[],
};

describe("modelo de referencia del bot difícil: el de los profes", () => {
  it("es un modelo válido", () => {
    expect(validarModelo(modeloDeReferencia())).toMatchObject({ ok: true });
  });

  it("es el boosting más grande que permiten los límites, entrenado con los datos limpios del notebook", () => {
    const modelo = modeloDeReferencia();
    expect(modelo).toMatchObject({
      nombre: "modelo-de-los-profes",
      algoritmo: "boosting",
      parametros: { n_estimators: 100, max_depth: 3 },
    });
    // Un árbol por ronda y por acción.
    expect(modelo.arboles).toHaveLength(300);
    expect(modelo.metricas?.acierto_test).toBeGreaterThan(0.65);
  });

  it("da probabilidades de verdad, no siempre la misma acción", () => {
    const vista: VistaTurno = { turno: 1, yo: lado, rival: lado };
    const probabilidades = predecir(modeloDeReferencia(), construirEntradas(vista));
    expect(Object.values(probabilidades).reduce((a, b) => a + b)).toBeCloseTo(1);
    expect(Math.max(...Object.values(probabilidades))).toBeLessThan(1);
  });

  it("cada llamada da una copia: cambiar una no cambia el modelo del bot", () => {
    const una = modeloDeReferencia();
    una.arboles.length = 0;
    expect(modeloDeReferencia().arboles).toHaveLength(300);
  });
});
