import { describe, expect, it } from "vitest";
import { FASES, permite, type Fase } from "@/servidor/fases";
import { pasosDelPanel, type SituacionDelEquipo } from "./pasos";

function situacion(fase: Fase, cambios: Partial<SituacionDelEquipo> = {}): SituacionDelEquipo {
  return {
    fase,
    permisos: {
      enviar_modelo: permite(fase, "enviar_modelo"),
      forja: permite(fase, "forja"),
      sparring: permite(fase, "sparring"),
      bonus: permite(fase, "bonus"),
    },
    tieneModelo: false,
    tieneForja: false,
    medallas: 0,
    ...cambios,
  };
}

const resumen = (pasos: ReturnType<typeof pasosDelPanel>) =>
  pasos.map((paso) => `${paso.numero} ${paso.abierto ? "abierto" : "cerrado"}${paso.hecho ? " hecho" : ""}`);

describe("pasosDelPanel", () => {
  it("son siempre los mismos 5 pasos, en orden, cada uno con su página", () => {
    for (const fase of FASES) {
      expect(
        pasosDelPanel(situacion(fase)).map(({ numero, titulo, enlace }) => ({ numero, titulo, enlace })),
      ).toEqual([
        { numero: 1, titulo: "Abre el notebook", enlace: null },
        { numero: 2, titulo: "Modelos", enlace: "/equipo/modelos" },
        { numero: 3, titulo: "Forja", enlace: "/equipo/forja" },
        { numero: 4, titulo: "Sparring", enlace: "/equipo/sparring" },
        { numero: 5, titulo: "Torneo", enlace: "/equipo/torneo" },
      ]);
    }
  });

  it("en la preparación está todo cerrado", () => {
    const pasos = pasosDelPanel(situacion("preparacion"));
    expect(resumen(pasos)).toEqual(["1 cerrado", "2 cerrado", "3 cerrado", "4 cerrado", "5 cerrado"]);
    expect(pasos[0]?.texto).toBe("Espera a que los profes empiecen el entrenamiento.");
  });

  it("al empezar el entrenamiento: notebook, modelos y forja abiertos; el sparring pide modelo y forja", () => {
    const pasos = pasosDelPanel(situacion("entrenamiento"));
    expect(resumen(pasos)).toEqual(["1 abierto", "2 abierto", "3 abierto", "4 cerrado", "5 cerrado"]);
    expect(pasos.map((paso) => paso.texto)).toEqual([
      "Abre el notebook en Colab, entrena un modelo y envíalo con tu código de equipo.",
      "Todavía no has enviado ningún modelo. Aparecerán aquí cuando los envíes desde el notebook.",
      "Elige arma y armadura, reparte tus puntos y ponle nombre a tu gladiador.",
      "Para luchar necesitas un modelo y un gladiador forjado.",
      "El torneo empieza cuando los profes cierren el mercado.",
    ]);
  });

  it("con modelo pero sin forja, o al revés, el sparring dice lo que falta", () => {
    const sinForja = pasosDelPanel(situacion("entrenamiento", { tieneModelo: true }));
    expect(resumen(sinForja)).toEqual(["1 abierto hecho", "2 abierto hecho", "3 abierto", "4 cerrado", "5 cerrado"]);
    expect(sinForja[3]?.texto).toBe("Para luchar te falta forjar tu gladiador.");

    const sinModelo = pasosDelPanel(situacion("entrenamiento", { tieneForja: true }));
    expect(resumen(sinModelo)).toEqual(["1 abierto", "2 abierto", "3 abierto hecho", "4 cerrado", "5 cerrado"]);
    expect(sinModelo[3]?.texto).toBe("Para luchar te falta enviar un modelo desde el notebook.");
  });

  it("con modelo y forja se abre el sparring; queda hecho al ganar una medalla", () => {
    const listo = pasosDelPanel(situacion("entrenamiento", { tieneModelo: true, tieneForja: true }));
    expect(resumen(listo)).toEqual([
      "1 abierto hecho",
      "2 abierto hecho",
      "3 abierto hecho",
      "4 abierto",
      "5 cerrado",
    ]);
    expect(listo[3]?.texto).toBe("Prueba tu gladiador contra los bots y gana medallas.");

    const conMedallas = pasosDelPanel(
      situacion("entrenamiento", { tieneModelo: true, tieneForja: true, medallas: 2 }),
    );
    expect(conMedallas[3]).toMatchObject({ abierto: true, hecho: true, texto: "Llevas 2 de 4 medallas." });
    expect(
      pasosDelPanel(situacion("entrenamiento", { tieneModelo: true, tieneForja: true, medallas: 1 }))[3]?.texto,
    ).toBe("Llevas 1 de 4 medallas.");
  });

  it("con el mercado cerrado: no hay notebook ni sparring, modelos y forja se pueden ver, y se abre el torneo", () => {
    const fases: Fase[] = ["mercado_cerrado", "ronda_1", "bonus_1", "ronda_2", "bonus_2", "final", "premios"];
    for (const fase of fases) {
      const pasos = pasosDelPanel(situacion(fase, { tieneModelo: true, tieneForja: true, medallas: 1 }));
      expect(resumen(pasos), fase).toEqual([
        "1 cerrado hecho",
        "2 abierto hecho",
        "3 abierto hecho",
        "4 cerrado hecho",
        "5 abierto",
      ]);
      expect(pasos[0]?.texto).toBe("El mercado está cerrado: ya no se pueden enviar modelos.");
      expect(pasos[1]?.texto).toBe("El mercado está cerrado: puedes ver tus modelos, pero no cambiarlos.");
      expect(pasos[2]?.texto).toBe("El mercado está cerrado: puedes ver tu gladiador, pero no cambiarlo.");
      expect(pasos[3]?.texto).toBe("El mercado está cerrado: ya no hay sparring.");
    }
  });

  it("el paso del torneo dice lo que toca en cada fase", () => {
    const texto = (fase: Fase) => pasosDelPanel(situacion(fase))[4]?.texto;
    expect(texto("mercado_cerrado")).toBe("El mercado está cerrado. El torneo está a punto de empezar.");
    expect(texto("ronda_1")).toBe("Se está jugando: Ronda 1. Mira cómo va tu gladiador.");
    expect(texto("final")).toBe("Se está jugando: Final. Mira cómo va tu gladiador.");
    expect(texto("bonus_1")).toBe("Puntos extra: si te has clasificado, reparte tus 3 puntos.");
    expect(texto("bonus_2")).toBe("Puntos extra: si te has clasificado, reparte tus 3 puntos.");
    expect(texto("premios")).toBe("El torneo ha terminado. Mira cómo ha quedado.");
  });

  it("sin modelo ni forja al cerrar el mercado, lo avisa", () => {
    const pasos = pasosDelPanel(situacion("mercado_cerrado"));
    expect(pasos[1]?.texto).toBe(
      "No enviaste ningún modelo: tu gladiador juega el torneo con el modelo de reserva.",
    );
    expect(pasos[2]?.texto).toBe("No forjaste a tiempo: tu gladiador lleva el equipo por defecto.");
    expect(resumen(pasos).slice(1, 3)).toEqual(["2 abierto", "3 abierto"]);
  });
});
