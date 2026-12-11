// @vitest-environment happy-dom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Biblioteca } from "./biblioteca";
import { datosDeEquipo, servidorFalso } from "./pruebas";
import type { ModeloDeBiblioteca } from "./tipos";

vi.mock("./navegar", () => ({ irA: vi.fn() }));

const MODELOS: ModeloDeBiblioteca[] = [
  {
    id: "m2",
    numero: 2,
    nombre: "bosque-profundo",
    algoritmo: "bosque",
    nombreAlgoritmo: "Random Forest",
    aciertoNotebook: 0.52,
    notaTestOculto: 0.487,
    creadoEn: "2026-12-16T09:42:00.000Z",
    activo: false,
  },
  {
    id: "m1",
    numero: 1,
    nombre: "mi primer árbol",
    algoritmo: "arbol",
    nombreAlgoritmo: "Árbol de decisión",
    aciertoNotebook: null,
    notaTestOculto: null,
    creadoEn: "2026-12-16T09:10:00.000Z",
    activo: true,
  },
];

const biblioteca = (modelos = MODELOS) => ({
  modelos,
  modeloActivoId: modelos.find((modelo) => modelo.activo)?.id ?? null,
  mensaje: "📚 Tienes 2 modelos en la biblioteca.",
});

const fila = async (numero: string) =>
  within((await screen.findByRole("cell", { name: numero })).closest("tr") as HTMLElement);

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Biblioteca", () => {
  it("enseña los modelos con su algoritmo, la hora y las dos notas", async () => {
    servidorFalso({
      "GET /api/equipo": [200, datosDeEquipo("entrenamiento", { modeloActivoId: "m1" })],
      "GET /api/equipo/modelos": [200, biblioteca()],
    });
    render(<Biblioteca />);

    const segundo = await fila("#2");
    expect((segundo.getByLabelText("Nombre del modelo #2") as HTMLInputElement).value).toBe("bosque-profundo");
    expect(segundo.getByText("Random Forest")).toBeDefined();
    expect(segundo.getByText("10:42")).toBeDefined();
    expect(segundo.getByText("52 %")).toBeDefined();
    expect(segundo.getByText("49 %")).toBeDefined();
    expect(segundo.getByRole("button", { name: "Usar el modelo #2" })).toBeDefined();

    const primero = await fila("#1");
    expect(primero.getByText("✅ Activo")).toBeDefined();
    expect(primero.queryByRole("button", { name: "Usar el modelo #1" })).toBeNull();
    // Sin nota todavía.
    expect(primero.getAllByText("—")).toHaveLength(2);
    expect(screen.queryByText("El mercado está cerrado: los modelos ya no se pueden cambiar.")).toBeNull();
  });

  it("elegir el modelo activo: lo manda a la API, enseña su mensaje y recarga la lista", async () => {
    const servidor = servidorFalso({
      "GET /api/equipo": [200, datosDeEquipo("entrenamiento", { modeloActivoId: "m1" })],
      "GET /api/equipo/modelos": [200, biblioteca()],
      "PUT /api/equipo/modelo-activo": [200, { modeloActivoId: "m2", mensaje: "✅ Tu gladiador lucha ahora con el modelo #2." }],
    });
    render(<Biblioteca />);

    const segundo = await fila("#2");
    servidor.responder("GET /api/equipo/modelos", [
      200,
      biblioteca(MODELOS.map((modelo) => ({ ...modelo, activo: modelo.id === "m2" }))),
    ]);
    await userEvent.click(segundo.getByRole("button", { name: "Usar el modelo #2" }));

    expect(servidor.cambios()).toEqual([
      { metodo: "PUT", ruta: "/api/equipo/modelo-activo", cuerpo: { modeloId: "m2" } },
    ]);
    expect((await screen.findByRole("status")).textContent).toBe("✅ Tu gladiador lucha ahora con el modelo #2.");
    await waitFor(async () => expect((await fila("#2")).getByText("✅ Activo")).toBeDefined());
    expect((await fila("#1")).getByRole("button", { name: "Usar el modelo #1" })).toBeDefined();
  });

  it("cambiar el nombre: lo manda a la API y enseña su mensaje", async () => {
    const servidor = servidorFalso({
      "GET /api/equipo": [200, datosDeEquipo("entrenamiento", { modeloActivoId: "m1" })],
      "GET /api/equipo/modelos": [200, biblioteca()],
      "PATCH /api/equipo/modelos/m2": [200, { mensaje: "✅ El modelo #2 ahora se llama «el bueno»." }],
    });
    render(<Biblioteca />);

    const segundo = await fila("#2");
    const nombre = segundo.getByLabelText("Nombre del modelo #2");
    await userEvent.clear(nombre);
    await userEvent.type(nombre, "el bueno");
    await userEvent.click(segundo.getByRole("button", { name: "Guardar el nombre del modelo #2" }));

    expect(servidor.cambios()).toEqual([
      { metodo: "PATCH", ruta: "/api/equipo/modelos/m2", cuerpo: { nombre: "el bueno" } },
    ]);
    expect((await screen.findByRole("status")).textContent).toBe("✅ El modelo #2 ahora se llama «el bueno».");
  });

  it("si la API rechaza el cambio, enseña el error", async () => {
    servidorFalso({
      "GET /api/equipo": [200, datosDeEquipo("entrenamiento", { modeloActivoId: "m1" })],
      "GET /api/equipo/modelos": [200, biblioteca()],
      "PATCH /api/equipo/modelos/m2": [400, { mensaje: "❌ Escribe un nombre para el modelo." }],
    });
    render(<Biblioteca />);

    const segundo = await fila("#2");
    await userEvent.clear(segundo.getByLabelText("Nombre del modelo #2"));
    await userEvent.click(segundo.getByRole("button", { name: "Guardar el nombre del modelo #2" }));

    expect((await screen.findByRole("alert")).textContent).toBe("❌ Escribe un nombre para el modelo.");
  });

  it("con el mercado cerrado se ven los modelos, pero no se pueden cambiar", async () => {
    servidorFalso({
      "GET /api/equipo": [200, datosDeEquipo("ronda_1", { modeloActivoId: "m1" })],
      "GET /api/equipo/modelos": [200, biblioteca()],
    });
    render(<Biblioteca />);

    const segundo = await fila("#2");
    expect(segundo.getByText("bosque-profundo")).toBeDefined();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByText("El mercado está cerrado: los modelos ya no se pueden cambiar.")).toBeDefined();
  });

  it("sin modelos: explica cómo conseguir el primero", async () => {
    servidorFalso({
      "GET /api/equipo": [200, datosDeEquipo("entrenamiento")],
      "GET /api/equipo/modelos": [200, { modelos: [], modeloActivoId: null, mensaje: "📚 Todavía no has enviado ningún modelo." }],
    });
    render(<Biblioteca />);

    expect(await screen.findByText("📚 Todavía no has enviado ningún modelo.")).toBeDefined();
    expect(screen.getByText("Entrena un modelo en el notebook y envíalo con tu código de equipo: aparecerá aquí.")).toBeDefined();
    expect(screen.queryByRole("table")).toBeNull();
  });
});
