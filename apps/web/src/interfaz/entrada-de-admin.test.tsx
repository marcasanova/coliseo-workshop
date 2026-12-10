// @vitest-environment happy-dom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EntradaDeAdmin } from "./entrada-de-admin";
import { irA } from "./navegar";
import { servidorFalso } from "./pruebas";

vi.mock("./navegar", () => ({ irA: vi.fn() }));

beforeEach(() => {
  vi.mocked(irA).mockClear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("EntradaDeAdmin", () => {
  it("pide la contraseña sin enseñarla", () => {
    render(<EntradaDeAdmin />);
    expect(screen.getByRole("heading", { level: 1, name: "Coliseo · Admin" })).toBeDefined();
    expect((screen.getByLabelText("Contraseña de admin") as HTMLInputElement).type).toBe("password");
    expect((screen.getByRole("link", { name: "Soy de un equipo" }) as HTMLAnchorElement).getAttribute("href")).toBe("/");
  });

  it("con la contraseña buena: abre la sesión y va al panel de admin", async () => {
    const servidor = servidorFalso({ "POST /api/admin/sesion": [200, { mensaje: "✅ Hola, admin." }] });
    render(<EntradaDeAdmin />);

    await userEvent.type(screen.getByLabelText("Contraseña de admin"), "secreta");
    await userEvent.click(screen.getByRole("button", { name: "Entrar" }));

    await waitFor(() => expect(irA).toHaveBeenCalledWith("/admin"));
    expect(servidor.cambios()).toEqual([
      { metodo: "POST", ruta: "/api/admin/sesion", cuerpo: { contrasena: "secreta" } },
    ]);
  });

  it("con la contraseña mala: enseña el error y no se mueve", async () => {
    servidorFalso({ "POST /api/admin/sesion": [401, { mensaje: "❌ Contraseña incorrecta." }] });
    render(<EntradaDeAdmin />);

    await userEvent.type(screen.getByLabelText("Contraseña de admin"), "otra");
    await userEvent.click(screen.getByRole("button", { name: "Entrar" }));

    expect((await screen.findByRole("alert")).textContent).toBe("❌ Contraseña incorrecta.");
    expect(irA).not.toHaveBeenCalled();
    expect((screen.getByRole("button", { name: "Entrar" }) as HTMLButtonElement).disabled).toBe(false);
  });
});
