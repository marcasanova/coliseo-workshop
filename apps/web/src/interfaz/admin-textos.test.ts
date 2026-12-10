import { describe, expect, it } from "vitest";
import { FASES } from "@/servidor/fases";
import { pasoSiguiente, preguntaDeVuelta } from "./admin-textos";

describe("pasoSiguiente", () => {
  it("si no queda nada por hacer, no hay paso", () => {
    expect(pasoSiguiente(null)).toBeNull();
    expect(pasoSiguiente(undefined)).toBeNull();
  });

  it("lanzar una subronda: manda su número y no pide confirmación", () => {
    expect(pasoSiguiente({ accion: "subronda", subronda: 2 })).toEqual({
      boton: "Lanzar la subronda 2",
      ruta: "/api/admin/torneo/subronda",
      metodo: "POST",
      cuerpo: { subronda: 2 },
      pregunta: null,
    });
  });

  it("lanzar un desempate: manda su número de tanda", () => {
    expect(pasoSiguiente({ accion: "desempate", tanda: 1 })).toEqual({
      boton: "Lanzar el desempate 1",
      ruta: "/api/admin/torneo/desempate",
      metodo: "POST",
      cuerpo: { tanda: 1 },
      pregunta: null,
    });
  });

  it("cambiar de fase: manda la fase y pide confirmación", () => {
    expect(pasoSiguiente({ accion: "fase", fase: "entrenamiento" })).toEqual({
      boton: "Empezar el entrenamiento",
      ruta: "/api/admin/fase",
      metodo: "PUT",
      cuerpo: { fase: "entrenamiento" },
      pregunta: "¿Empezar el entrenamiento? Los equipos podrán enviar modelos, forjar y hacer sparring.",
    });
  });

  it("cada fase tiene su botón y su pregunta", () => {
    const textos = (fase: (typeof FASES)[number]) => {
      const paso = pasoSiguiente({ accion: "fase", fase });
      return [paso?.boton, paso?.pregunta];
    };
    expect(textos("mercado_cerrado")).toEqual([
      "Cerrar el mercado",
      "¿Cerrar el mercado? Se congelan los gladiadores: los equipos ya no podrán cambiar de modelo ni de forja. Al que le falte algo se le asigna por defecto.",
    ]);
    expect(textos("ronda_1")).toEqual(["Empezar la Ronda 1", "¿Empezar la Ronda 1? A partir de aquí no se puede volver atrás."]);
    expect(textos("ronda_2")).toEqual(["Empezar la Ronda 2", "¿Empezar la Ronda 2? A partir de aquí no se puede volver atrás."]);
    expect(textos("final")).toEqual(["Empezar la Final", "¿Empezar la Final? A partir de aquí no se puede volver atrás."]);
    expect(textos("bonus_1")).toEqual([
      "Abrir los puntos extra",
      "¿Cerrar la ronda y abrir los puntos extra? Los clasificados repartirán 3 puntos.",
    ]);
    expect(textos("bonus_2")).toEqual([
      "Abrir los puntos extra",
      "¿Cerrar la ronda y abrir los puntos extra? Los clasificados repartirán 3 puntos.",
    ]);
    expect(textos("premios")).toEqual(["Dar los premios", "¿Cerrar la final y dar los premios?"]);
  });

  it("ninguna fase se queda sin botón ni pregunta", () => {
    for (const fase of FASES) {
      const paso = pasoSiguiente({ accion: "fase", fase });
      expect(paso?.boton, fase).toBeTruthy();
      expect(paso?.pregunta, fase).toMatch(/^¿.+\?/);
      expect(paso?.cuerpo).toEqual({ fase });
    }
  });
});

describe("preguntaDeVuelta", () => {
  it("volver a la preparación cierra lo que estaba abierto", () => {
    expect(preguntaDeVuelta("preparacion")).toBe(
      "¿Volver a «Preparación»? Los equipos dejarán de poder enviar modelos, forjar y hacer sparring.",
    );
  });

  it("volver al entrenamiento reabre el mercado", () => {
    expect(preguntaDeVuelta("entrenamiento")).toBe(
      "¿Volver a «Entrenamiento»? El mercado se vuelve a abrir y los gladiadores dejan de estar congelados.",
    );
  });
});
