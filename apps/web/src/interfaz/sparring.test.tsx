// @vitest-environment happy-dom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { datosDeEquipo, servidorFalso } from "./pruebas";
import { Sparring } from "./sparring";
import type { DatosDeSparring, ForjaDeEquipo, Medallas, ModeloDeBiblioteca } from "./tipos";

vi.mock("./navegar", () => ({ irA: vi.fn() }));

// El combate de verdad lleva su reloj y tiene sus propios tests: aquí basta uno de mentira
// que diga quién lucha y deje terminarlo con un botón.
vi.mock("./combate", () => ({
  Combate: ({ nombres, alTerminar }: { nombres: { a: string; b: string }; alTerminar?: () => void }) => (
    <div>
      <p>
        Combate: {nombres.a} contra {nombres.b}
      </p>
      <button type="button" onClick={alTerminar}>
        (terminar el combate)
      </button>
    </div>
  ),
}));

const FORJA: ForjaDeEquipo = {
  nombre: "Lobo",
  color1: "#112233",
  color2: "#445566",
  grito: "",
  arma: "espada",
  armadura: "media",
  puntos: { fuerza: 2, velocidad: 2, defensa: 1 },
  stats: { fuerza: 12, velocidad: 13, defensa: 9 },
};

const modelo = (id: string, numero: number, nombre: string, activo: boolean): ModeloDeBiblioteca => ({
  id,
  numero,
  nombre,
  algoritmo: "arbol",
  nombreAlgoritmo: "Árbol de decisión",
  aciertoNotebook: null,
  notaTestOculto: null,
  creadoEn: "2026-12-16T09:10:00.000Z",
  activo,
});

const BIBLIOTECA = {
  modelos: [modelo("m2", 2, "bosque", false), modelo("m1", 1, "arbolito", true)],
  modeloActivoId: "m1",
  mensaje: "📚 Tienes 2 modelos en la biblioteca.",
};

const SIN_MEDALLAS: Medallas = { facil: false, medio: false, dificil: false, leon: false };

function combate(cambios: Partial<DatosDeSparring> = {}): DatosDeSparring & { mensaje: string } {
  return {
    id: "c1",
    bot: "medio",
    semilla: 7,
    resultado: "victoria",
    vidaFinal: 90,
    turnos: 12,
    aciertos: 8,
    registro: { vidaInicial: { a: 200, b: 200 }, turnos: [], resultado: "a", motivo: "ko" },
    gladiador: { nombre: "Lobo", arma: "espada", armadura: "media", stats: FORJA.stats, esLeon: false, color1: "#112233", color2: "#445566", grito: "" },
    rival: { nombre: "Bot medio", arma: "lanza", armadura: "ligera", stats: { fuerza: 9, velocidad: 18, defensa: 4 }, esLeon: false },
    modelo: { id: "m1", numero: 1, nombre: "arbolito" },
    medallas: { ...SIN_MEDALLAS, medio: true },
    medallaNueva: true,
    mensaje: "🏆 ¡Victoria contra el Bot medio! Te quedan 90 de vida y tu modelo acertó 8 de 12 jugadas. 🏅 ¡Medalla nueva!",
    ...cambios,
  };
}

const listo = (medallas: Medallas = SIN_MEDALLAS) =>
  datosDeEquipo("entrenamiento", { forja: FORJA, modeloActivoId: "m1", medallas });

const medallas = () =>
  within(screen.getByRole("list", { name: "Medallas" }))
    .getAllByRole("listitem")
    .map((medalla) => medalla.textContent);

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Sparring", () => {
  it("enseña los cuatro rivales, las medallas y el modelo que va a luchar", async () => {
    servidorFalso({
      "GET /api/equipo": [200, listo({ ...SIN_MEDALLAS, facil: true })],
      "GET /api/equipo/modelos": [200, BIBLIOTECA],
    });
    render(<Sparring />);

    for (const rival of ["Bot fácil", "Bot medio", "Bot difícil", "León"]) {
      expect(await screen.findByRole("button", { name: `Luchar contra: ${rival}` })).toBeDefined();
    }
    expect(medallas()).toEqual(["🏅 Bot fácil", "⬜ Bot medio", "⬜ Bot difícil", "⬜ León"]);

    const selector = screen.getByLabelText("Modelo que lucha") as HTMLSelectElement;
    expect(selector.value).toBe("m1");
    expect(within(selector).getAllByRole("option").map((opcion) => opcion.textContent)).toEqual([
      "#2 bosque",
      "#1 arbolito (activo)",
    ]);
  });

  it("luchar: manda el rival y el modelo, enseña el combate y no cuenta el final hasta que acaba", async () => {
    const servidor = servidorFalso({
      "GET /api/equipo": [200, listo()],
      "GET /api/equipo/modelos": [200, BIBLIOTECA],
      "POST /api/equipo/sparring": [201, combate()],
    });
    render(<Sparring />);

    await userEvent.click(await screen.findByRole("button", { name: "Luchar contra: Bot medio" }));
    expect(servidor.cambios()).toEqual([
      { metodo: "POST", ruta: "/api/equipo/sparring", cuerpo: { bot: "medio", modeloId: "m1" } },
    ]);

    expect(await screen.findByText("Combate: Lobo contra Bot medio")).toBeDefined();
    expect(screen.getByText("Lucha el modelo #1 «arbolito».")).toBeDefined();
    // Mientras se ve el combate no se destripa cómo acaba.
    expect(screen.queryByText(/Victoria/)).toBeNull();
    // Ni se lanza otro combate encima.
    expect((screen.getByRole("button", { name: "Luchar contra: León" }) as HTMLButtonElement).disabled).toBe(true);
    expect(medallas()).toEqual(["⬜ Bot fácil", "⬜ Bot medio", "⬜ Bot difícil", "⬜ León"]);

    await userEvent.click(screen.getByRole("button", { name: "(terminar el combate)" }));
    expect((screen.getByRole("button", { name: "Luchar contra: León" }) as HTMLButtonElement).disabled).toBe(false);
    expect(screen.getByRole("status").textContent).toBe(
      "🏆 ¡Victoria contra el Bot medio! Te quedan 90 de vida y tu modelo acertó 8 de 12 jugadas. 🏅 ¡Medalla nueva!",
    );
    expect(medallas()).toEqual(["⬜ Bot fácil", "🏅 Bot medio", "⬜ Bot difícil", "⬜ León"]);
  });

  it("al acabar el combate, baja hasta el resultado para que se vea sin buscarlo", async () => {
    servidorFalso({
      "GET /api/equipo": [200, listo()],
      "GET /api/equipo/modelos": [200, BIBLIOTECA],
      "POST /api/equipo/sparring": [201, combate()],
    });
    const bajar = vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(() => {});
    render(<Sparring />);

    await userEvent.click(await screen.findByRole("button", { name: "Luchar contra: Bot medio" }));
    await screen.findByText("Combate: Lobo contra Bot medio");
    expect(bajar).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "(terminar el combate)" }));
    expect(bajar).toHaveBeenCalledTimes(1);
    expect(bajar.mock.contexts[0]).toBe(screen.getByRole("status"));
    bajar.mockRestore();
  });

  it("se puede luchar con otro modelo de la biblioteca", async () => {
    const servidor = servidorFalso({
      "GET /api/equipo": [200, listo()],
      "GET /api/equipo/modelos": [200, BIBLIOTECA],
      "POST /api/equipo/sparring": [201, combate({ bot: "leon", modelo: { id: "m2", numero: 2, nombre: "bosque" } })],
    });
    render(<Sparring />);

    await userEvent.selectOptions(await screen.findByLabelText("Modelo que lucha"), "m2");
    await userEvent.click(screen.getByRole("button", { name: "Luchar contra: León" }));

    expect(servidor.cambios()).toEqual([
      { metodo: "POST", ruta: "/api/equipo/sparring", cuerpo: { bot: "leon", modeloId: "m2" } },
    ]);
    expect(await screen.findByText("Lucha el modelo #2 «bosque».")).toBeDefined();
  });

  it("si la API no deja luchar, enseña el error y no hay combate", async () => {
    servidorFalso({
      "GET /api/equipo": [200, listo()],
      "GET /api/equipo/modelos": [200, BIBLIOTECA],
      "POST /api/equipo/sparring": [403, { mensaje: "⛔ Ahora no se puede hacer sparring." }],
    });
    render(<Sparring />);

    await userEvent.click(await screen.findByRole("button", { name: "Luchar contra: Bot fácil" }));
    expect((await screen.findByRole("alert")).textContent).toBe("⛔ Ahora no se puede hacer sparring.");
    expect(screen.queryByText(/Combate:/)).toBeNull();
  });

  it("sin modelo: manda al notebook y no deja luchar", async () => {
    servidorFalso({
      "GET /api/equipo": [200, datosDeEquipo("entrenamiento", { forja: FORJA })],
      "GET /api/equipo/modelos": [200, { modelos: [], modeloActivoId: null, mensaje: "📚 Todavía no has enviado ningún modelo." }],
    });
    render(<Sparring />);

    expect(await screen.findByText("Antes de luchar, envía un modelo desde el notebook.")).toBeDefined();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("sin forjar: manda a la forja y no deja luchar", async () => {
    servidorFalso({
      "GET /api/equipo": [200, datosDeEquipo("entrenamiento", { modeloActivoId: "m1" })],
      "GET /api/equipo/modelos": [200, BIBLIOTECA],
    });
    render(<Sparring />);

    expect(await screen.findByText(/Antes de luchar, forja tu gladiador/)).toBeDefined();
    expect((screen.getByRole("link", { name: "Ir a la forja" }) as HTMLAnchorElement).getAttribute("href")).toBe("/equipo/forja");
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("antes del entrenamiento: todavía no hay sparring", async () => {
    servidorFalso({
      "GET /api/equipo": [200, datosDeEquipo("preparacion")],
      "GET /api/equipo/modelos": [200, { modelos: [], modeloActivoId: null, mensaje: "" }],
    });
    render(<Sparring />);

    expect(await screen.findByText("El sparring se abre cuando los profes empiecen el entrenamiento.")).toBeDefined();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("con el mercado cerrado: ya no hay sparring, pero se ven las medallas", async () => {
    servidorFalso({
      "GET /api/equipo": [200, datosDeEquipo("ronda_1", { forja: FORJA, modeloActivoId: "m1", medallas: { ...SIN_MEDALLAS, leon: true } })],
      "GET /api/equipo/modelos": [200, BIBLIOTECA],
    });
    render(<Sparring />);

    expect(await screen.findByText("El mercado está cerrado: ya no hay sparring.")).toBeDefined();
    expect(medallas()).toEqual(["⬜ Bot fácil", "⬜ Bot medio", "⬜ Bot difícil", "🏅 León"]);
    expect(screen.queryByRole("button")).toBeNull();
  });
});
