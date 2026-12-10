// @vitest-environment happy-dom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { leerCodigo } from "./codigo-guardado";
import { Entrada } from "./entrada";
import { irA } from "./navegar";

vi.mock("./navegar", () => ({ irA: vi.fn() }));

function servidorQueResponde(estado: number, cuerpo: unknown) {
  const fetchFalso = vi.fn(async (ruta: string, opciones?: RequestInit) => {
    void ruta;
    void opciones;
    return Response.json(cuerpo, { status: estado });
  });
  vi.stubGlobal("fetch", fetchFalso);
  return fetchFalso;
}

beforeEach(() => {
  vi.mocked(irA).mockClear();
  window.sessionStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Entrada", () => {
  it("pide el código del equipo", () => {
    render(<Entrada />);
    expect(screen.getByRole("heading", { level: 1, name: "Coliseo" })).toBeDefined();
    expect(screen.getByLabelText("Código de equipo")).toBeDefined();
    expect(screen.getByRole("button", { name: "Entrar" })).toBeDefined();
  });

  it("con un código bueno: abre la sesión, guarda el código para el notebook y va al panel", async () => {
    const fetchFalso = servidorQueResponde(200, { equipo: "Lobos", mensaje: "✅ Hola, equipo Lobos." });
    render(<Entrada />);

    await userEvent.type(screen.getByLabelText("Código de equipo"), " lobo-1234 ");
    await userEvent.click(screen.getByRole("button", { name: "Entrar" }));

    await waitFor(() => expect(irA).toHaveBeenCalledWith("/equipo"));
    expect(fetchFalso).toHaveBeenCalledTimes(1);
    const [ruta, opciones] = fetchFalso.mock.calls[0] ?? [];
    expect(ruta).toBe("/api/sesion");
    expect(opciones).toMatchObject({ method: "POST", body: '{"codigo":" lobo-1234 "}' });
    expect(leerCodigo()).toBe("LOBO-1234");
  });

  it("con un código malo: enseña el mensaje de la API y no se mueve", async () => {
    servidorQueResponde(401, { mensaje: "❌ Ese código de equipo no existe. Revísalo y vuelve a probar." });
    render(<Entrada />);

    await userEvent.type(screen.getByLabelText("Código de equipo"), "NADA-0000");
    await userEvent.click(screen.getByRole("button", { name: "Entrar" }));

    expect((await screen.findByRole("alert")).textContent).toBe(
      "❌ Ese código de equipo no existe. Revísalo y vuelve a probar.",
    );
    expect(irA).not.toHaveBeenCalled();
    expect(leerCodigo()).toBeNull();
    // Se puede volver a intentar.
    expect((screen.getByRole("button", { name: "Entrar" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("mientras se comprueba el código, el botón no se puede volver a pulsar", async () => {
    let responder: (respuesta: Response) => void = () => {};
    const fetchFalso = vi.fn(() => new Promise<Response>((resolver) => (responder = resolver)));
    vi.stubGlobal("fetch", fetchFalso);
    render(<Entrada />);

    await userEvent.type(screen.getByLabelText("Código de equipo"), "LOBO-1234");
    await userEvent.click(screen.getByRole("button", { name: "Entrar" }));

    const boton = screen.getByRole("button", { name: "Entrando…" }) as HTMLButtonElement;
    expect(boton.disabled).toBe(true);
    await userEvent.click(boton);
    expect(fetchFalso).toHaveBeenCalledTimes(1);

    responder(Response.json({ equipo: "Lobos", mensaje: "✅ Hola, equipo Lobos." }));
    await waitFor(() => expect(irA).toHaveBeenCalledWith("/equipo"));
  });
});
