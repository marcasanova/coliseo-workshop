import { construirEntradas, predecir, validarModelo, type Accion, type VistaTurno } from "@coliseo/motor";
import { describe, expect, it } from "vitest";
import { modeloDeReferencia } from "./modelo-de-referencia";

const lado = {
  arma: "espada" as const,
  armadura: "media" as const,
  stats: { fuerza: 10, velocidad: 10, defensa: 8 },
  vidaPct: 100,
  esLeon: false,
  ultimas: [] as Accion[],
};

/** Lo que el modelo juega cuando la última acción del rival fue esa. */
function juega(ultimaDelRival: Accion | null): Accion {
  const vista: VistaTurno = {
    turno: ultimaDelRival ? 2 : 1,
    yo: lado,
    rival: { ...lado, ultimas: ultimaDelRival ? [ultimaDelRival] : [] },
  };
  const probabilidades = predecir(modeloDeReferencia(), construirEntradas(vista));
  const [mejor] = Object.entries(probabilidades).sort(([, a], [, b]) => b - a);
  return mejor?.[0] as Accion;
}

describe("modelo de referencia (provisional) del bot difícil", () => {
  it("es un modelo válido", () => {
    expect(validarModelo(modeloDeReferencia())).toMatchObject({ ok: true });
  });

  it("contrarresta la última acción del rival y ataca en el primer turno", () => {
    expect(juega(null)).toBe("atacar");
    expect(juega("atacar")).toBe("defender");
    expect(juega("fuerte")).toBe("atacar");
    expect(juega("defender")).toBe("fuerte");
  });
});
