// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Forja } from "./forja";
import { datosDeEquipo, servidorFalso } from "./pruebas";
import type { ForjaDeEquipo } from "./tipos";

vi.mock("./navegar", () => ({ irA: vi.fn() }));

const GUARDADA: ForjaDeEquipo = {
  nombre: "Lobo",
  color1: "#112233",
  color2: "#445566",
  grito: "¡Auuu!",
  arma: "hacha",
  armadura: "pesada",
  puntos: { fuerza: 1, velocidad: 4, defensa: 0 },
  stats: { fuerza: 13, velocidad: 9, defensa: 14 },
};

/** El texto de la vista previa: «Fuerza 10 · Velocidad 11 · Defensa 8». */
const stats = () => screen.getByLabelText("Stats de tu gladiador").textContent;
const pulsar = (nombre: string, veces = 1) =>
  Promise.all(
    Array.from({ length: veces }, () => userEvent.click(screen.getByRole("button", { name: nombre }))),
  );

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Forja", () => {
  it("sin forjar: empieza con espada, armadura media y los 5 puntos por repartir", async () => {
    servidorFalso({ "GET /api/equipo": [200, datosDeEquipo("entrenamiento")] });
    render(<Forja />);

    expect(((await screen.findByLabelText("Nombre del gladiador")) as HTMLInputElement).value).toBe("");
    expect((screen.getByLabelText("Arma") as HTMLSelectElement).value).toBe("espada");
    expect((screen.getByLabelText("Armadura") as HTMLSelectElement).value).toBe("media");
    expect(stats()).toBe("Fuerza 10 · Velocidad 11 · Defensa 8");
    expect(screen.getByText("Te quedan 5 de 5 puntos por repartir.")).toBeDefined();
    expect((screen.getByRole("button", { name: "Guardar la forja" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("explica qué hace cada stat y da una pista para elegir, sin decir cuál es la mejor", async () => {
    servidorFalso({ "GET /api/equipo": [200, datosDeEquipo("entrenamiento")] });
    render(<Forja />);

    const ayuda = await screen.findByRole("list", { name: "Qué hace cada stat" });
    expect(ayuda.textContent).toContain("Fuerza: más daño con el Ataque fuerte.");
    expect(ayuda.textContent).toContain("Velocidad: más daño con Atacar.");
    expect(ayuda.textContent).toContain("Defensa: más daño al Defender y menos daño de todos los golpes que recibes.");
    expect(
      screen.getByText("La mejor combinación depende de cómo juega vuestro modelo: probad varias en el sparring."),
    ).toBeDefined();
  });

  it("la vista previa cambia con el arma, la armadura y los puntos", async () => {
    servidorFalso({ "GET /api/equipo": [200, datosDeEquipo("entrenamiento")] });
    render(<Forja />);

    await userEvent.selectOptions(await screen.findByLabelText("Arma"), "lanza");
    expect(stats()).toBe("Fuerza 7 · Velocidad 14 · Defensa 8");
    await userEvent.selectOptions(screen.getByLabelText("Armadura"), "pesada");
    expect(stats()).toBe("Fuerza 7 · Velocidad 10 · Defensa 14");

    await pulsar("Más Fuerza", 2);
    await pulsar("Más Defensa");
    expect(stats()).toBe("Fuerza 9 · Velocidad 10 · Defensa 15");
    expect(screen.getByText("Te quedan 2 de 5 puntos por repartir.")).toBeDefined();

    await pulsar("Menos Fuerza");
    expect(stats()).toBe("Fuerza 8 · Velocidad 10 · Defensa 15");
    expect(screen.getByText("Te quedan 3 de 5 puntos por repartir.")).toBeDefined();
  });

  it("no deja repartir más puntos de los que hay ni bajar de cero", async () => {
    servidorFalso({ "GET /api/equipo": [200, datosDeEquipo("entrenamiento")] });
    render(<Forja />);

    await screen.findByLabelText("Arma");
    expect((screen.getByRole("button", { name: "Menos Velocidad" }) as HTMLButtonElement).disabled).toBe(true);
    await pulsar("Más Velocidad", 5);

    expect(screen.getByText("✅ Has repartido los 5 puntos.")).toBeDefined();
    for (const stat of ["Fuerza", "Velocidad", "Defensa"]) {
      expect((screen.getByRole("button", { name: `Más ${stat}` }) as HTMLButtonElement).disabled).toBe(true);
    }
    expect((screen.getByRole("button", { name: "Menos Velocidad" }) as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByRole("button", { name: "Guardar la forja" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("guardar: manda la forja entera a la API y enseña su mensaje", async () => {
    const servidor = servidorFalso({
      "GET /api/equipo": [200, datosDeEquipo("entrenamiento")],
      "PUT /api/equipo/forja": [200, { mensaje: "✅ Forja guardada: «Hiena» está listo para luchar." }],
    });
    render(<Forja />);

    await userEvent.type(await screen.findByLabelText("Nombre del gladiador"), "Hiena");
    await userEvent.type(screen.getByLabelText("Grito de guerra (opcional)"), "¡A por ellos!");
    fireEvent.change(screen.getByLabelText("Color principal"), { target: { value: "#00aa00" } });
    fireEvent.change(screen.getByLabelText("Color secundario"), { target: { value: "#0000bb" } });
    await userEvent.selectOptions(screen.getByLabelText("Arma"), "tridente");
    await userEvent.selectOptions(screen.getByLabelText("Armadura"), "ligera");
    await pulsar("Más Fuerza", 3);
    await pulsar("Más Velocidad", 2);
    await userEvent.click(screen.getByRole("button", { name: "Guardar la forja" }));

    expect(servidor.cambios()).toEqual([
      {
        metodo: "PUT",
        ruta: "/api/equipo/forja",
        cuerpo: {
          nombre: "Hiena",
          color1: "#00aa00",
          color2: "#0000bb",
          grito: "¡A por ellos!",
          arma: "tridente",
          armadura: "ligera",
          puntos: { fuerza: 3, velocidad: 2, defensa: 0 },
        },
      },
    ]);
    expect((await screen.findByRole("status")).textContent).toBe("✅ Forja guardada: «Hiena» está listo para luchar.");
  });

  it("si la API rechaza la forja, enseña el error", async () => {
    servidorFalso({
      "GET /api/equipo": [200, datosDeEquipo("entrenamiento")],
      "PUT /api/equipo/forja": [400, { mensaje: "❌ Ponle un nombre a tu gladiador (máximo 30 caracteres)." }],
    });
    render(<Forja />);

    await screen.findByLabelText("Arma");
    await pulsar("Más Defensa", 5);
    await userEvent.click(screen.getByRole("button", { name: "Guardar la forja" }));

    expect((await screen.findByRole("alert")).textContent).toBe(
      "❌ Ponle un nombre a tu gladiador (máximo 30 caracteres).",
    );
  });

  it("con la forja ya guardada: el formulario empieza con ella", async () => {
    servidorFalso({ "GET /api/equipo": [200, datosDeEquipo("entrenamiento", { forja: GUARDADA })] });
    render(<Forja />);

    expect(((await screen.findByLabelText("Nombre del gladiador")) as HTMLInputElement).value).toBe("Lobo");
    expect((screen.getByLabelText("Grito de guerra (opcional)") as HTMLInputElement).value).toBe("¡Auuu!");
    expect((screen.getByLabelText("Color principal") as HTMLInputElement).value).toBe("#112233");
    expect((screen.getByLabelText("Color secundario") as HTMLInputElement).value).toBe("#445566");
    expect((screen.getByLabelText("Arma") as HTMLSelectElement).value).toBe("hacha");
    expect((screen.getByLabelText("Armadura") as HTMLSelectElement).value).toBe("pesada");
    expect(stats()).toBe("Fuerza 13 · Velocidad 9 · Defensa 14");
    expect(screen.getByText("✅ Has repartido los 5 puntos.")).toBeDefined();
  });

  it("con el mercado cerrado: enseña el gladiador, sin formulario", async () => {
    servidorFalso({ "GET /api/equipo": [200, datosDeEquipo("ronda_1", { forja: GUARDADA })] });
    render(<Forja />);

    expect(await screen.findByText("La forja está cerrada: tu gladiador ya no se puede cambiar.")).toBeDefined();
    expect(screen.getByRole("heading", { name: "Lobo" })).toBeDefined();
    expect(screen.getByText("Hacha y armadura pesada.")).toBeDefined();
    expect(screen.getByText("«¡Auuu!»")).toBeDefined();
    expect(stats()).toBe("Fuerza 13 · Velocidad 9 · Defensa 14");
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("con el mercado cerrado y sin haber forjado: explica que lleva el equipo por defecto", async () => {
    servidorFalso({ "GET /api/equipo": [200, datosDeEquipo("mercado_cerrado")] });
    render(<Forja />);

    expect(
      await screen.findByText(
        "No has forjado a tiempo: tu gladiador lucha con el equipo por defecto. Lo puedes ver en la página del torneo.",
      ),
    ).toBeDefined();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("antes del entrenamiento: la forja todavía no está abierta", async () => {
    servidorFalso({ "GET /api/equipo": [200, datosDeEquipo("preparacion")] });
    render(<Forja />);

    expect(await screen.findByText("La forja se abre cuando los profes empiecen el entrenamiento.")).toBeDefined();
    expect(screen.queryByRole("button")).toBeNull();
  });
});
