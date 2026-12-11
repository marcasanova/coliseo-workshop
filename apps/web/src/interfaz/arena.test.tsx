// @vitest-environment happy-dom
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Arena } from "./arena";
import { combateDePrueba, rondaDePrueba, servidorFalso, torneoDePrueba } from "./pruebas";
import type { CombateDelTorneo, RondaDelTorneo } from "./tipos";

vi.mock("./navegar", () => ({ irA: vi.fn() }));

// El combate de verdad lleva su reloj y tiene sus tests: aquí, uno de mentira que dice
// quién lucha y se termina con un botón.
vi.mock("./combate", () => ({
  Combate: ({ nombres, controles, alTerminar }: { nombres: { a: string; b: string }; controles?: boolean; alTerminar?: () => void }) => (
    <div data-testid="combate" data-controles={String(controles)}>
      <p>
        {nombres.a} contra {nombres.b}
      </p>
      <button type="button" onClick={alTerminar}>
        (terminar {nombres.a} contra {nombres.b})
      </button>
    </div>
  ),
}));

/** El aviso de Realtime, para dispararlo desde el test. */
const avisos = vi.hoisted(() => ({ alCambiar: null as null | (() => void) }));
vi.mock("./use-avisos-del-torneo", () => ({
  useAvisosDelTorneo: (alCambiar: () => void) => {
    avisos.alCambiar = alCambiar;
  },
}));

const RUTA = "GET /api/arena/subronda";
const REGISTRO = { vidaInicial: { a: 200, b: 200 }, turnos: [], resultado: "a" as const, motivo: "ko" as const };

const conRegistro = (combate: CombateDelTorneo): CombateDelTorneo => ({ ...combate, registro: REGISTRO });

/** Una subronda con dos combates: Lobo contra Hiena y Lince contra Oso. */
function subronda(numero: number, cambios: Partial<RondaDelTorneo> = {}): RondaDelTorneo {
  return rondaDePrueba({
    subrondasJugadas: numero,
    ultimo: {
      esDesempate: false,
      subronda: numero,
      combates: [
        conRegistro(combateDePrueba(`c${numero}a`, "e1", "e2")),
        conRegistro(combateDePrueba(`c${numero}b`, "e4", "e3", { resultado: "b", vidaA: 0, vidaB: 60, orden: 2 })),
      ],
    },
    ...cambios,
  });
}

const combates = () => screen.queryAllByTestId("combate").map((combate) => combate.querySelector("p")?.textContent);
const terminar = (duelo: string) => userEvent.click(screen.getByRole("button", { name: `(terminar ${duelo})` }));

beforeEach(() => {
  avisos.alCambiar = null;
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Arena", () => {
  it("antes del torneo: el título y cómo va el taller", async () => {
    servidorFalso({
      [RUTA]: [200, torneoDePrueba("entrenamiento", { plan: [], gladiadores: [], mensaje: "🏋️ Entrenamiento: los equipos preparan su gladiador." })],
    });
    render(<Arena />);

    expect(await screen.findByText("🏋️ Entrenamiento: los equipos preparan su gladiador.")).toBeDefined();
    expect(screen.getByRole("heading", { level: 1, name: "Coliseo" })).toBeDefined();
    expect(combates()).toEqual([]);
  });

  it("con el mercado cerrado: presenta a los gladiadores y el plan del torneo", async () => {
    servidorFalso({ [RUTA]: [200, torneoDePrueba("mercado_cerrado")] });
    render(<Arena />);

    expect(await screen.findByRole("heading", { level: 1, name: "Los gladiadores" })).toBeDefined();
    expect(screen.getByText("Ronda 1 (4 gladiadores) → Final (2 gladiadores)")).toBeDefined();
    for (const nombre of ["Lobo", "Hiena", "Oso", "Lince"]) {
      expect(screen.getByRole("group", { name: nombre })).toBeDefined();
    }
  });

  it("al empezar una ronda, antes de la primera subronda: quién la juega", async () => {
    servidorFalso({
      [RUTA]: [200, torneoDePrueba("ronda_1", { ronda: rondaDePrueba({ subrondasJugadas: 0, ultimo: null }) })],
    });
    render(<Arena />);

    expect(await screen.findByRole("heading", { level: 1, name: "Ronda 1" })).toBeDefined();
    expect(screen.getByText("Luchan: Lobo, Hiena, Oso y Lince.")).toBeDefined();
    expect(combates()).toEqual([]);
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("una subronda: todos sus combates a la vez, sin botones, y la clasificación solo cuando acaban todos", async () => {
    servidorFalso({ [RUTA]: [200, torneoDePrueba("ronda_1", { ronda: subronda(1) })] });
    render(<Arena />);

    expect(await screen.findByRole("heading", { level: 1, name: "Ronda 1 · Subronda 1 de 3" })).toBeDefined();
    expect(combates()).toEqual(["Lobo contra Hiena", "Lince contra Oso"]);
    expect(screen.getAllByTestId("combate").map((combate) => combate.dataset.controles)).toEqual(["false", "false"]);
    expect(screen.queryByRole("table", { name: "Clasificación" })).toBeNull();

    await terminar("Lobo contra Hiena");
    expect(screen.queryByRole("table", { name: "Clasificación" })).toBeNull();

    await terminar("Lince contra Oso");
    expect(screen.getByRole("table", { name: "Clasificación" })).toBeDefined();
    // Los combates se quedan a la vista, con su final.
    expect(combates()).toEqual(["Lobo contra Hiena", "Lince contra Oso"]);
  });

  it("quien lucha contra el león, lucha contra «León»", async () => {
    const ronda = subronda(1);
    ronda.ultimo!.combates = [conRegistro(combateDePrueba("c1", "e1", null))];
    servidorFalso({ [RUTA]: [200, torneoDePrueba("ronda_1", { ronda })] });
    render(<Arena />);

    await screen.findByRole("heading", { level: 1 });
    await waitFor(() => expect(combates()).toEqual(["Lobo contra León"]));
  });

  it("Saltar los combates enseña ya los resultados y la clasificación; Repetir los vuelve a poner", async () => {
    servidorFalso({ [RUTA]: [200, torneoDePrueba("ronda_1", { ronda: subronda(1) })] });
    render(<Arena />);

    await userEvent.click(await screen.findByRole("button", { name: "Saltar los combates" }));
    expect(combates()).toEqual([]);
    expect(screen.getByRole("table", { name: "Clasificación" })).toBeDefined();
    expect(
      within(screen.getByRole("list", { name: "Resultados" })).getAllByRole("listitem").map((uno) => uno.textContent),
    ).toEqual(["🏆 Lobo vence a Hiena (120 a 0 de vida, en 14 turnos).", "🏆 Oso vence a Lince (60 a 0 de vida, en 14 turnos)."]);
    expect(screen.queryByRole("button", { name: "Saltar los combates" })).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "Repetir los combates" }));
    expect(combates()).toEqual(["Lobo contra Hiena", "Lince contra Oso"]);
    expect(screen.queryByRole("table", { name: "Clasificación" })).toBeNull();
  });

  it("cuando llega el aviso de una subronda nueva, pide los datos y la anima desde el principio", async () => {
    const servidor = servidorFalso({ [RUTA]: [200, torneoDePrueba("ronda_1", { ronda: subronda(1) })] });
    render(<Arena />);

    await userEvent.click(await screen.findByRole("button", { name: "Saltar los combates" }));
    expect(screen.getByRole("table", { name: "Clasificación" })).toBeDefined();
    const antes = servidor.llamadas.length;

    servidor.responder(RUTA, [200, torneoDePrueba("ronda_1", { ronda: subronda(2) })]);
    await act(async () => avisos.alCambiar?.());

    expect(servidor.llamadas.length).toBe(antes + 1);
    expect(await screen.findByRole("heading", { level: 1, name: "Ronda 1 · Subronda 2 de 3" })).toBeDefined();
    expect(combates()).toEqual(["Lobo contra Hiena", "Lince contra Oso"]);
    expect(screen.queryByRole("table", { name: "Clasificación" })).toBeNull();
  });

  it("si vuelven a llegar los datos de la misma subronda, no se pierde lo ya visto", async () => {
    const servidor = servidorFalso({ [RUTA]: [200, torneoDePrueba("ronda_1", { ronda: subronda(1) })] });
    render(<Arena />);

    await userEvent.click(await screen.findByRole("button", { name: "Saltar los combates" }));
    servidor.responder(RUTA, [200, torneoDePrueba("ronda_1", { ronda: subronda(1) })]);
    await act(async () => avisos.alCambiar?.());

    expect(screen.getByRole("table", { name: "Clasificación" })).toBeDefined();
    expect(combates()).toEqual([]);
  });

  it("un desempate se anuncia como desempate", async () => {
    const ronda = subronda(1, { subrondasJugadas: 3, completa: true, tandasDeDesempate: 1 });
    ronda.ultimo = { ...ronda.ultimo!, esDesempate: true, subronda: 1 };
    servidorFalso({ [RUTA]: [200, torneoDePrueba("ronda_1", { ronda })] });
    render(<Arena />);

    expect(await screen.findByRole("heading", { level: 1, name: "Ronda 1 · Desempate 1" })).toBeDefined();
  });

  it("puntos extra: los clasificados y quién ha repartido ya", async () => {
    servidorFalso({
      [RUTA]: [
        200,
        torneoDePrueba("bonus_1", {
          ronda: subronda(3, { completa: true }),
          puntosExtra: {
            porRepartir: 3,
            clasificados: ["e3", "e1"],
            repartidos: [{ equipoId: "e1", puntos: { fuerza: 2, velocidad: 0, defensa: 1 }, automatico: false }],
          },
        }),
      ],
    });
    render(<Arena />);

    expect(await screen.findByRole("heading", { level: 1, name: "Puntos extra" })).toBeDefined();
    expect(screen.getByText("Los clasificados reparten 3 puntos extra entre Fuerza, Velocidad y Defensa.")).toBeDefined();
    const lista = within(screen.getByRole("list", { name: "Clasificados" })).getAllByRole("listitem");
    expect(lista.map((uno) => uno.textContent)).toEqual(["⏳ Oso (Osos)", "✅ Lobo (Lobos)"]);
    // En el proyector no se destripa el reparto de cada uno, ni se repiten los combates.
    expect(screen.queryByText(/\+2 Fuerza/)).toBeNull();
    expect(combates()).toEqual([]);
  });

  it("premios: el podio", async () => {
    servidorFalso({ [RUTA]: [200, torneoDePrueba("premios", { ranking: ["e3", "e1", "e2", "e4"] })] });
    render(<Arena />);

    expect(await screen.findByRole("heading", { level: 1, name: "🏆 Premios" })).toBeDefined();
    const podio = within(screen.getByRole("list", { name: "Clasificación final" })).getAllByRole("listitem");
    expect(podio.map((puesto) => puesto.textContent)).toEqual([
      "🥇 Oso (Osos)",
      "🥈 Lobo (Lobos)",
      "🥉 Hiena (Hienas)",
      " Lince (Linces)",
    ]);
  });

  it("si la API falla, enseña el error", async () => {
    servidorFalso({ [RUTA]: [500, { mensaje: "❌ Algo ha fallado en el servidor. Avisa a los profes." }] });
    render(<Arena />);

    expect((await screen.findByRole("alert")).textContent).toBe("❌ Algo ha fallado en el servidor. Avisa a los profes.");
  });
});
