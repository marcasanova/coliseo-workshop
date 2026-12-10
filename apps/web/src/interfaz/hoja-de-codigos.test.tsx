// @vitest-environment happy-dom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apuntarCodigo } from "./codigos-de-admin";
import { HojaDeCodigos } from "./hoja-de-codigos";
import { imprimir } from "./navegar";
import { servidorFalso } from "./pruebas";

vi.mock("./navegar", () => ({ irA: vi.fn(), imprimir: vi.fn() }));

const equipo = (id: string, nombre: string) => ({
  id,
  nombre,
  creadoEn: "2026-12-16T09:00:00.000Z",
  modelos: 0,
  modeloActivo: null,
  forja: null,
  combatesDeSparring: 0,
});

const tarjetas = () =>
  within(screen.getByRole("list", { name: "Códigos de los equipos" }))
    .getAllByRole("listitem")
    .map((tarjeta) => tarjeta.textContent);

beforeEach(() => {
  window.localStorage.clear();
  vi.mocked(imprimir).mockClear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("HojaDeCodigos", () => {
  it("una tarjeta por equipo, con su código y la dirección de la web", async () => {
    apuntarCodigo("e1", "LOBO-1234");
    apuntarCodigo("e2", "HIENA-5678");
    servidorFalso({
      "GET /api/admin/equipos": [200, { equipos: [equipo("e1", "Lobos"), equipo("e2", "Hienas")], mensaje: "👥 Hay 2 equipos." }],
    });
    render(<HojaDeCodigos />);

    await screen.findByRole("list", { name: "Códigos de los equipos" });
    expect(tarjetas()).toEqual([
      `Equipo LobosEntra en ${window.location.origin} con este código:LOBO-1234`,
      `Equipo HienasEntra en ${window.location.origin} con este código:HIENA-5678`,
    ]);
    expect(screen.queryByText(/no tiene apuntado/)).toBeNull();
  });

  it("avisa de los equipos cuyo código no está apuntado en este navegador, y no les hace tarjeta", async () => {
    apuntarCodigo("e1", "LOBO-1234");
    servidorFalso({
      "GET /api/admin/equipos": [
        200,
        { equipos: [equipo("e1", "Lobos"), equipo("e2", "Hienas"), equipo("e3", "Osos")], mensaje: "👥 Hay 3 equipos." },
      ],
    });
    render(<HojaDeCodigos />);

    expect(
      await screen.findByText(
        "Este navegador no tiene apuntado el código de: Hienas, Osos. Dales un código nuevo desde el panel para que salgan en la hoja.",
      ),
    ).toBeDefined();
    expect(tarjetas()).toHaveLength(1);
  });

  it("no enseña códigos de equipos que ya no existen", async () => {
    apuntarCodigo("e1", "LOBO-1234");
    apuntarCodigo("viejo", "VIEJO-0000");
    servidorFalso({ "GET /api/admin/equipos": [200, { equipos: [equipo("e1", "Lobos")], mensaje: "👥 Hay 1 equipo." }] });
    render(<HojaDeCodigos />);

    await screen.findByRole("list", { name: "Códigos de los equipos" });
    expect(tarjetas()).toHaveLength(1);
    expect(screen.queryByText(/VIEJO-0000/)).toBeNull();
  });

  it("sin equipos: lo dice", async () => {
    servidorFalso({ "GET /api/admin/equipos": [200, { equipos: [], mensaje: "👥 Hay 0 equipos." }] });
    render(<HojaDeCodigos />);

    expect(await screen.findByText("Todavía no hay equipos: créalos en el panel.")).toBeDefined();
    expect(screen.queryByRole("button", { name: "Imprimir" })).toBeNull();
  });

  it("el botón abre el diálogo de impresión", async () => {
    apuntarCodigo("e1", "LOBO-1234");
    servidorFalso({ "GET /api/admin/equipos": [200, { equipos: [equipo("e1", "Lobos")], mensaje: "👥 Hay 1 equipo." }] });
    render(<HojaDeCodigos />);

    await userEvent.click(await screen.findByRole("button", { name: "Imprimir" }));
    expect(imprimir).toHaveBeenCalledTimes(1);
  });
});
