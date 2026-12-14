import {
  gladiadorDeBot,
  resumenDe,
  simularCombate,
  type Accion,
  type Probabilidades,
  type RegistroCombate,
  type RegistroLado,
  type RegistroTurno,
} from "@coliseo/motor";
import { describe, expect, it } from "vitest";
import { NOMBRE_ACCION, porcentaje, reproducir } from "./reproductor";

const NOMBRES = { a: "Lobo", b: "Hiena" };

const PROBABILIDADES: Record<Accion, Probabilidades> = {
  atacar: { atacar: 0.7, fuerte: 0.2, defender: 0.1 },
  fuerte: { atacar: 0.25, fuerte: 0.6, defender: 0.15 },
  defender: { atacar: 0.3, fuerte: 0.15, defender: 0.55 },
};

function lado(accion: Accion, vida: number, cambios: Partial<RegistroLado> = {}): RegistroLado {
  return {
    accion,
    probabilidades: PROBABILIDADES[accion],
    danioRecibido: 0,
    vida,
    furia: false,
    fatiga: 1,
    ...cambios,
  };
}

function registro(turnos: Array<[RegistroLado, RegistroLado]>, fin: Partial<RegistroCombate> = {}): RegistroCombate {
  return {
    vidaInicial: { a: 200, b: 200 },
    turnos: turnos.map(([a, b], i): RegistroTurno => ({ turno: i + 1, a, b })),
    resultado: "a",
    motivo: "ko",
    ...fin,
  };
}

describe("porcentaje", () => {
  it("escribe una probabilidad como porcentaje sin decimales", () => {
    expect(porcentaje(0.7)).toBe("70 %");
    expect(porcentaje(0.335)).toBe("34 %");
    expect(porcentaje(1)).toBe("100 %");
    expect(porcentaje(0)).toBe("0 %");
  });
});

describe("reproducir", () => {
  it("las acciones tienen nombre en castellano", () => {
    expect(NOMBRE_ACCION).toEqual({ atacar: "Atacar", fuerte: "Fuerte", defender: "Defender" });
  });

  it("empieza con una escena antes del primer turno, con toda la vida y sin acciones", () => {
    const { escenas } = reproducir(
      registro([[lado("atacar", 200), lado("defender", 200)]], { vidaInicial: { a: 200, b: 300 } }),
      NOMBRES,
    );
    expect(escenas[0]).toEqual({
      turno: 0,
      a: {
        vida: 200,
        vidaMaxima: 200,
        vidaPct: 100,
        accion: null,
        probabilidad: null,
        preferida: null,
        danioRecibido: 0,
        furia: false,
        fatiga: 1,
        ko: false,
      },
      b: {
        vida: 300,
        vidaMaxima: 300,
        vidaPct: 100,
        accion: null,
        probabilidad: null,
        preferida: null,
        danioRecibido: 0,
        furia: false,
        fatiga: 1,
        ko: false,
      },
      texto: "Lobo contra Hiena.",
    });
  });

  it("hay una escena por turno, con la acción, su probabilidad, el daño y la vida que queda", () => {
    const { escenas } = reproducir(
      registro([
        [lado("atacar", 200), lado("fuerte", 180, { danioRecibido: 20 })],
        [lado("fuerte", 170, { danioRecibido: 30, furia: true, fatiga: 0.8 }), lado("fuerte", 150, { danioRecibido: 30 })],
      ]),
      NOMBRES,
    );
    expect(escenas).toHaveLength(3);
    expect(escenas.map((escena) => escena.turno)).toEqual([0, 1, 2]);
    expect(escenas[1]?.a).toEqual({
      vida: 200,
      vidaMaxima: 200,
      vidaPct: 100,
      accion: "atacar",
      probabilidad: 0.7,
      preferida: "atacar",
      danioRecibido: 0,
      furia: false,
      fatiga: 1,
      ko: false,
    });
    expect(escenas[1]?.b).toMatchObject({ vida: 180, vidaPct: 90, accion: "fuerte", probabilidad: 0.6, danioRecibido: 20 });
    expect(escenas[2]?.a).toMatchObject({ vida: 170, vidaPct: 85, furia: true, fatiga: 0.8, danioRecibido: 30 });
  });

  it("cuenta cada turno con una frase", () => {
    const { escenas } = reproducir(
      registro([
        [lado("atacar", 200), lado("fuerte", 180, { danioRecibido: 20 })],
        [lado("fuerte", 170, { danioRecibido: 30 }), lado("fuerte", 145, { danioRecibido: 35 })],
        [lado("defender", 170), lado("defender", 145)],
      ]),
      NOMBRES,
    );
    expect(escenas.slice(1).map((escena) => escena.texto)).toEqual([
      "Turno 1: Lobo usa Atacar (70 %) y Hiena usa Fuerte (60 %). Hiena pierde 20 de vida.",
      "Turno 2: Lobo usa Fuerte (60 %) y Hiena usa Fuerte (60 %). Lobo pierde 30 de vida y Hiena pierde 35.",
      "Turno 3: Lobo usa Defender (55 %) y Hiena usa Defender (55 %). Nadie recibe daño.",
    ]);
  });

  it("si la fatiga prohibía la acción más probable, dice cuál prefería el modelo", () => {
    const queriaFuerte = lado("atacar", 200, { probabilidades: PROBABILIDADES.fuerte });
    const { escenas } = reproducir(registro([[queriaFuerte, lado("defender", 200)]]), NOMBRES);
    expect(escenas[1]?.a).toMatchObject({ accion: "atacar", probabilidad: 0.25, preferida: "fuerte" });
    expect(escenas[1]?.b).toMatchObject({ accion: "defender", preferida: "defender" });
  });

  it("el porcentaje de vida se mide sobre la vida inicial de cada uno (el león tiene más)", () => {
    const { escenas } = reproducir(
      registro([[lado("atacar", 150), lado("atacar", 150)]], { vidaInicial: { a: 200, b: 300 } }),
      NOMBRES,
    );
    expect(escenas[1]?.a.vidaPct).toBe(75);
    expect(escenas[1]?.b.vidaPct).toBe(50);
  });

  it("a quien le queda vida nunca se le enseña un 0 %, y quien cae queda en KO", () => {
    const { escenas } = reproducir(
      registro([[lado("atacar", 0.4), lado("atacar", 0, { danioRecibido: 12 })]]),
      NOMBRES,
    );
    expect(escenas[1]?.a).toMatchObject({ vidaPct: 1, ko: false });
    expect(escenas[1]?.b).toMatchObject({ vidaPct: 0, ko: true });
  });

  describe("desenlace", () => {
    const hasta = (vidaA: number, vidaB: number, fin: Partial<RegistroCombate>) =>
      reproducir(
        registro(
          [
            [lado("atacar", 200), lado("atacar", 200)],
            [lado("atacar", vidaA), lado("atacar", vidaB)],
          ],
          fin,
        ),
        NOMBRES,
      );

    it("victoria por KO", () => {
      expect(hasta(60, 0, { resultado: "a", motivo: "ko" })).toMatchObject({
        resultado: "a",
        motivo: "ko",
        ganador: "Lobo",
        desenlace: "🏆 Gana Lobo por KO en el turno 2.",
      });
      expect(hasta(0, 45, { resultado: "b", motivo: "ko" })).toMatchObject({
        ganador: "Hiena",
        desenlace: "🏆 Gana Hiena por KO en el turno 2.",
      });
    });

    it("doble KO", () => {
      expect(hasta(0, 0, { resultado: "empate", motivo: "doble_ko" })).toMatchObject({
        ganador: null,
        desenlace: "🤝 Empate: los dos caen en el turno 2.",
      });
    });

    it("límite de turnos: gana quien tiene más vida", () => {
      expect(hasta(50, 80, { resultado: "b", motivo: "limite" })).toMatchObject({
        ganador: "Hiena",
        desenlace: "⏱️ ¡Tiempo! Se acaban los 2 turnos y gana Hiena, con más vida (80 contra 50).",
      });
    });

    it("límite de turnos con la misma vida: empate", () => {
      expect(hasta(50, 50, { resultado: "empate", motivo: "limite" })).toMatchObject({
        ganador: null,
        desenlace: "⏱️ ¡Tiempo! Se acaban los 2 turnos con la misma vida (50): empate.",
      });
    });
  });

  it("un registro sin turnos se reproduce igual: solo la escena inicial", () => {
    const reproduccion = reproducir(registro([], { resultado: "b", motivo: "limite" }), NOMBRES);
    expect(reproduccion.escenas).toHaveLength(1);
    expect(reproduccion.ganador).toBe("Hiena");
  });

  it("no cambia el registro que recibe", () => {
    const original = registro([[lado("atacar", 200), lado("fuerte", 180, { danioRecibido: 20 })]]);
    const copia = structuredClone(original);
    reproducir(original, NOMBRES);
    expect(original).toEqual(copia);
  });

  it("con un combate de verdad: una escena por turno y la última cuadra con el resumen del motor", () => {
    const facil = gladiadorDeBot("facil");
    const leon = gladiadorDeBot("leon");
    for (const semilla of [1, 2, 3, 4, 5]) {
      const combate = simularCombate(facil, leon, { semilla });
      const { escenas, resultado, motivo } = reproducir(combate, { a: facil.nombre, b: leon.nombre });
      const ultima = escenas.at(-1);

      expect(escenas).toHaveLength(combate.turnos.length + 1);
      expect(resultado).toBe(combate.resultado);
      expect(motivo).toBe(combate.motivo);
      expect(ultima?.a.vida).toBe(resumenDe(combate, "a").vidaFinal);
      expect(ultima?.b.vida).toBe(resumenDe(combate, "b").vidaFinal);
      expect(escenas[0]?.b.vidaMaxima).toBe(300);
      // La vida nunca sube y el daño de cada escena es lo que baja.
      for (let i = 1; i < escenas.length; i++) {
        for (const quien of ["a", "b"] as const) {
          const antes = escenas[i - 1]?.[quien].vida ?? 0;
          const ahora = escenas[i]?.[quien];
          expect(ahora?.vida).toBeLessThanOrEqual(antes);
          expect(ahora?.vida).toBe(Math.max(0, antes - (ahora?.danioRecibido ?? 0)));
        }
      }
    }
  });
});
