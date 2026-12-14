// @vitest-environment happy-dom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HojaDeCodigos } from "./hoja-de-codigos";
import { imprimir } from "./navegar";
import { servidorFalso } from "./pruebas";
import type { EquipoDeAdmin } from "./tipos";

vi.mock("./navegar", () => ({ irA: vi.fn(), imprimir: vi.fn() }));

const equipo = (id: string, nombre: string, codigo: string | null): EquipoDeAdmin => ({
  id,
  nombre,
  codigo,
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
  vi.mocked(imprimir).mockClear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("HojaDeCodigos", () => {
  it("explica para qué sirve y hace una tarjeta por equipo, con su código y la dirección de la web", async () => {
    servidorFalso({
      "GET /api/admin/equipos": [
        200,
        { equipos: [equipo("e1", "Lobos", "LOBO-1234"), equipo("e2", "Hienas", "HIENA-5678")], mensaje: "👥 Hay 2 equipos." },
      ],
    });
    render(<HojaDeCodigos />);

    await screen.findByRole("list", { name: "Códigos de los equipos" });
    expect(screen.getByText(/una tarjeta por equipo para recortar y repartir/)).toBeDefined();
    expect(tarjetas()).toEqual([
      `Equipo LobosEntra en ${window.location.origin} con este código:LOBO-1234`,
      `Equipo HienasEntra en ${window.location.origin} con este código:HIENA-5678`,
    ]);
    expect(screen.queryByText(/no tienen código/)).toBeNull();
  });

  it("avisa de los equipos sin código guardado, y no les hace tarjeta", async () => {
    servidorFalso({
      "GET /api/admin/equipos": [
        200,
        {
          equipos: [equipo("e1", "Lobos", "LOBO-1234"), equipo("e2", "Hienas", null), equipo("e3", "Osos", null)],
          mensaje: "👥 Hay 3 equipos.",
        },
      ],
    });
    render(<HojaDeCodigos />);

    expect(
      await screen.findByText(
        "Estos equipos no tienen código guardado: Hienas, Osos. Dales un código nuevo desde el panel para que salgan en la hoja.",
      ),
    ).toBeDefined();
    expect(tarjetas()).toHaveLength(1);
  });

  it("sin equipos: lo dice", async () => {
    servidorFalso({ "GET /api/admin/equipos": [200, { equipos: [], mensaje: "👥 Hay 0 equipos." }] });
    render(<HojaDeCodigos />);

    expect(await screen.findByText("Todavía no hay equipos: créalos en el panel.")).toBeDefined();
    expect(screen.queryByRole("button", { name: "Imprimir" })).toBeNull();
  });

  it("el botón abre el diálogo de impresión", async () => {
    servidorFalso({
      "GET /api/admin/equipos": [200, { equipos: [equipo("e1", "Lobos", "LOBO-1234")], mensaje: "👥 Hay 1 equipo." }],
    });
    render(<HojaDeCodigos />);

    await userEvent.click(await screen.findByRole("button", { name: "Imprimir" }));
    expect(imprimir).toHaveBeenCalledTimes(1);
  });
});
