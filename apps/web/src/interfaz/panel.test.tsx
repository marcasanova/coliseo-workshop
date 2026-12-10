// @vitest-environment happy-dom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { permite, type Fase } from "@/servidor/fases";
import { guardarCodigo } from "./codigo-guardado";
import { Panel } from "./panel";
import type { DatosDeEquipo } from "./tipos";

vi.mock("./navegar", () => ({ irA: vi.fn() }));

const FORJA: DatosDeEquipo["forja"] = {
  nombre: "Colmillo",
  color1: "#aa0000",
  color2: "#ffffff",
  grito: "¡Auuu!",
  arma: "lanza",
  armadura: "ligera",
  puntos: { fuerza: 2, velocidad: 3, defensa: 0 },
  stats: { fuerza: 9, velocidad: 21, defensa: 3 },
};

function datos(fase: Fase, cambios: Partial<DatosDeEquipo> = {}): DatosDeEquipo & { mensaje: string } {
  return {
    equipo: { id: "e1", nombre: "Lobos" },
    fase,
    permisos: {
      enviar_modelo: permite(fase, "enviar_modelo"),
      forja: permite(fase, "forja"),
      sparring: permite(fase, "sparring"),
      bonus: permite(fase, "bonus"),
    },
    forja: null,
    modeloActivoId: null,
    medallas: { facil: false, medio: false, dificil: false, leon: false },
    mensaje: "✅ Equipo Lobos.",
    ...cambios,
  };
}

function servidorQueResponde(cuerpo: unknown, estado = 200) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json(cuerpo, { status: estado })),
  );
}

const paso = async (numero: number) => {
  const pasos = await screen.findAllByRole("listitem");
  return within(pasos[numero - 1] as HTMLElement);
};

beforeEach(() => {
  window.sessionStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Panel", () => {
  it("dice qué equipo es y en qué fase está el taller", async () => {
    servidorQueResponde(datos("entrenamiento"));
    render(<Panel notebookUrl="https://colab.research.google.com/drive/abc" />);

    expect(await screen.findByRole("heading", { level: 1, name: "Equipo Lobos" })).toBeDefined();
    expect(screen.getByText("Entrenamiento")).toBeDefined();
    expect(await screen.findAllByRole("listitem")).toHaveLength(5);
  });

  it("en el entrenamiento: botón del notebook, el código para copiar y enlaces a lo que está abierto", async () => {
    const escribir = vi.fn(async (texto: string) => void texto);
    vi.stubGlobal("navigator", { clipboard: { writeText: escribir } });
    guardarCodigo("lobo-1234");
    servidorQueResponde(datos("entrenamiento"));
    render(<Panel notebookUrl="https://colab.research.google.com/drive/abc" />);

    const notebook = await paso(1);
    const boton = notebook.getByRole("link", { name: "Abrir el notebook en Colab" }) as HTMLAnchorElement;
    expect(boton.href).toBe("https://colab.research.google.com/drive/abc");
    expect(boton.target).toBe("_blank");
    expect(boton.rel).toContain("noopener");
    expect(notebook.getByText("LOBO-1234")).toBeDefined();

    await userEvent.click(notebook.getByRole("button", { name: "Copiar el código" }));
    expect(escribir).toHaveBeenCalledWith("LOBO-1234");
    expect(notebook.getByRole("status").textContent).toBe("✅ Código copiado.");

    expect(((await paso(2)).getByRole("link", { name: "Modelos" }) as HTMLAnchorElement).pathname).toBe(
      "/equipo/modelos",
    );
    expect(((await paso(3)).getByRole("link", { name: "Forja" }) as HTMLAnchorElement).pathname).toBe(
      "/equipo/forja",
    );
    // Sin modelo ni forja, el sparring y el torneo no son enlaces.
    expect((await paso(4)).queryByRole("link")).toBeNull();
    expect((await paso(4)).getByText("Para luchar necesitas un modelo y un gladiador forjado.")).toBeDefined();
    expect((await paso(5)).queryByRole("link")).toBeNull();
  });

  it("si no tiene guardado el código, dice que use el de la entrada", async () => {
    servidorQueResponde(datos("entrenamiento"));
    render(<Panel notebookUrl="https://colab.research.google.com/drive/abc" />);

    const notebook = await paso(1);
    expect(notebook.getByText("En el notebook, usa el mismo código con el que has entrado aquí.")).toBeDefined();
    expect(notebook.queryByRole("button", { name: "Copiar el código" })).toBeNull();
  });

  it("si falta el enlace del notebook, lo dice en vez de poner un botón roto", async () => {
    servidorQueResponde(datos("entrenamiento"));
    render(<Panel notebookUrl={null} />);

    const notebook = await paso(1);
    expect(notebook.queryByRole("link")).toBeNull();
    expect(notebook.getByText("El enlace al notebook todavía no está puesto: pídeselo a los profes.")).toBeDefined();
  });

  it("con modelo, forja y medallas: se abre el sparring y se ven las medallas", async () => {
    servidorQueResponde(
      datos("entrenamiento", {
        forja: FORJA,
        modeloActivoId: "m1",
        medallas: { facil: true, medio: false, dificil: false, leon: true },
      }),
    );
    render(<Panel notebookUrl={null} />);

    const sparring = await paso(4);
    expect((sparring.getByRole("link", { name: "Sparring" }) as HTMLAnchorElement).pathname).toBe(
      "/equipo/sparring",
    );
    expect(sparring.getByText("Llevas 2 de 4 medallas.")).toBeDefined();
    expect(screen.getByText("Tu gladiador: Colmillo")).toBeDefined();
    expect(screen.getByText("🏅 Bot fácil")).toBeDefined();
    expect(screen.getByText("🏅 León")).toBeDefined();
    expect(screen.queryByText("🏅 Bot medio")).toBeNull();
  });

  it("en la preparación no hay nada que abrir", async () => {
    servidorQueResponde(datos("preparacion"));
    render(<Panel notebookUrl="https://colab.research.google.com/drive/abc" />);

    await screen.findAllByRole("listitem");
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getAllByText("Espera a que los profes empiecen el entrenamiento.")).toHaveLength(4);
  });

  it("con el mercado cerrado: el torneo es un enlace y el notebook ya no", async () => {
    servidorQueResponde(datos("ronda_1", { forja: FORJA, modeloActivoId: "m1" }));
    render(<Panel notebookUrl="https://colab.research.google.com/drive/abc" />);

    expect((await paso(1)).queryByRole("link")).toBeNull();
    expect(((await paso(5)).getByRole("link", { name: "Torneo" }) as HTMLAnchorElement).pathname).toBe(
      "/equipo/torneo",
    );
  });

  it("si la API falla, enseña el error", async () => {
    servidorQueResponde({ mensaje: "❌ Algo ha fallado en el servidor. Avisa a los profes." }, 500);
    render(<Panel notebookUrl={null} />);

    expect((await screen.findByRole("alert")).textContent).toBe(
      "❌ Algo ha fallado en el servidor. Avisa a los profes.",
    );
  });
});
