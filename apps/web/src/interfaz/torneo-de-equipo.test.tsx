// @vitest-environment happy-dom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  GLADIADORES,
  gladiadorDePrueba,
  rondaDePrueba,
  servidorFalso,
  torneoDeEquipoDePrueba,
} from "./pruebas";
import { TorneoDeEquipo } from "./torneo-de-equipo";

vi.mock("./navegar", () => ({ irA: vi.fn() }));

const RUTA = "GET /api/equipo/torneo";

/** Las filas de la clasificación, celda a celda. */
const filas = () =>
  within(screen.getByRole("table", { name: "Clasificación" }))
    .getAllByRole("row")
    .slice(1)
    .map((fila) => within(fila).getAllByRole("cell").map((celda) => celda.textContent));

const stats = () => screen.getByLabelText("Stats con los puntos extra").textContent;
const pulsar = async (nombre: string, veces = 1) => {
  for (let i = 0; i < veces; i++) {
    await userEvent.click(screen.getByRole("button", { name: nombre }));
  }
};

const BONUS = {
  ronda: rondaDePrueba({ subrondasJugadas: 3, completa: true }),
  puntosExtra: { porRepartir: 3, clasificados: ["e3", "e1"], repartidos: [] },
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("TorneoDeEquipo", () => {
  it("antes de cerrar el mercado: todavía no hay torneo", async () => {
    servidorFalso({
      [RUTA]: [200, torneoDeEquipoDePrueba("entrenamiento", { plan: [], gladiadores: [], mensaje: "🏋️ Entrenamiento: los equipos preparan su gladiador." })],
    });
    render(<TorneoDeEquipo />);

    expect(await screen.findByText("🏋️ Entrenamiento: los equipos preparan su gladiador.")).toBeDefined();
    expect(screen.getByText("El torneo empieza cuando los profes cierren el mercado.")).toBeDefined();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("con el mercado cerrado: enseña el plan y el gladiador del equipo", async () => {
    servidorFalso({ [RUTA]: [200, torneoDeEquipoDePrueba("mercado_cerrado")] });
    render(<TorneoDeEquipo />);

    expect(await screen.findByText("Ronda 1 (4 gladiadores) → Final (2 gladiadores)")).toBeDefined();
    const mio = within(screen.getByRole("group", { name: "Lobo" }));
    expect(mio.getByText("Espada y armadura media.")).toBeDefined();
    expect(mio.getByText("Fuerza 12 · Velocidad 13 · Defensa 9")).toBeDefined();
    expect(mio.getByText("Modelo: #1 «arbolito».")).toBeDefined();
    expect(screen.queryByText(/por defecto|de reserva/)).toBeNull();
  });

  it("avisa si el equipo juega con el modelo de reserva o con la forja por defecto", async () => {
    const mio = gladiadorDePrueba("e1", "Lobos", {
      modelo: { numero: null, nombre: "Modelo de reserva" },
      modeloPorDefecto: true,
      forjaPorDefecto: true,
    });
    servidorFalso({
      [RUTA]: [200, torneoDeEquipoDePrueba("mercado_cerrado", { gladiadores: [mio, ...GLADIADORES.slice(1)] })],
    });
    render(<TorneoDeEquipo />);

    expect(await screen.findByText("Modelo: «Modelo de reserva».")).toBeDefined();
    expect(screen.getByText("No enviasteis ningún modelo a tiempo: lucha con el modelo de reserva, que siempre ataca.")).toBeDefined();
    expect(screen.getByText("No forjasteis a tiempo: lleva el equipo por defecto.")).toBeDefined();
  });

  it("durante una ronda: la clasificación en orden, con mi fila resaltada, y los últimos combates", async () => {
    servidorFalso({ [RUTA]: [200, torneoDeEquipoDePrueba("ronda_1", { ronda: rondaDePrueba() })] });
    render(<TorneoDeEquipo />);

    expect(await screen.findByRole("heading", { name: "Ronda 1" })).toBeDefined();
    expect(screen.getByText("Subronda 1 de 3.")).toBeDefined();
    expect(screen.queryByText(/no juega esta ronda/)).toBeNull();
    expect(filas()).toEqual([
      ["1", "Oso", "Osos", "3", "1", "0", "0"],
      ["2", "Lobo", "Lobos", "3", "1", "0", "0"],
      ["3", "Hiena", "Hienas", "0", "0", "0", "1"],
      ["4", "Lince", "Linces", "0", "0", "0", "1"],
    ]);
    const tabla = within(screen.getByRole("table", { name: "Clasificación" })).getAllByRole("row");
    expect(tabla.map((fila) => fila.className)).toEqual(["", "pasa", "mio pasa", "", ""]);
    expect(screen.getByText("Pasan a la siguiente ronda los 2 primeros.")).toBeDefined();

    const resultados = within(screen.getByRole("list", { name: "Resultados" })).getAllByRole("listitem");
    expect(resultados.map((resultado) => resultado.textContent)).toEqual([
      "🏆 Lobo vence a Hiena (120 a 0 de vida, en 14 turnos).",
      "🏆 Oso vence a Lince (60 a 0 de vida, en 14 turnos).",
    ]);
    expect(screen.getByRole("heading", { name: "Subronda 1" })).toBeDefined();
  });

  it("antes de la primera subronda no hay combates que enseñar", async () => {
    servidorFalso({
      [RUTA]: [200, torneoDeEquipoDePrueba("ronda_1", { ronda: rondaDePrueba({ subrondasJugadas: 0, ultimo: null }) })],
    });
    render(<TorneoDeEquipo />);

    expect(await screen.findByText("Todavía no se ha jugado ninguna subronda.")).toBeDefined();
    expect(screen.queryByRole("list", { name: "Resultados" })).toBeNull();
  });

  it("un desempate se anuncia como tal, con los empatados", async () => {
    const ronda = rondaDePrueba({
      subrondasJugadas: 3,
      completa: true,
      tandasDeDesempate: 1,
      desempatesPendientes: [["e1", "e2"]],
      ultimo: rondaDePrueba().ultimo && { ...rondaDePrueba().ultimo!, esDesempate: true, subronda: 1 },
    });
    servidorFalso({ [RUTA]: [200, torneoDeEquipoDePrueba("ronda_1", { ronda })] });
    render(<TorneoDeEquipo />);

    expect(await screen.findByRole("heading", { name: "Desempate 1" })).toBeDefined();
    expect(screen.getByText("Se han jugado las 3 subrondas.")).toBeDefined();
    expect(screen.getByText("⚖️ Empate por resolver con un desempate: Lobo, Hiena.")).toBeDefined();
  });

  it("si mi gladiador no juega la ronda, lo dice", async () => {
    const ronda = rondaDePrueba({ ronda: 3, plazas: null, participantes: ["e3", "e2"], clasificacion: rondaDePrueba().clasificacion.filter((fila) => ["e3", "e2"].includes(fila.equipoId)) });
    servidorFalso({ [RUTA]: [200, torneoDeEquipoDePrueba("final", { ronda })] });
    render(<TorneoDeEquipo />);

    expect(await screen.findByRole("heading", { name: "Final" })).toBeDefined();
    expect(screen.getByText("Tu gladiador no juega esta ronda: se quedó en la anterior.")).toBeDefined();
    expect(screen.getByText("Quien acabe primero gana el torneo.")).toBeDefined();
  });

  it("puntos extra, clasificado: reparte los 3 puntos viendo cómo quedan sus stats y los guarda", async () => {
    const servidor = servidorFalso({
      [RUTA]: [200, torneoDeEquipoDePrueba("bonus_1", { ...BONUS, misPuntosExtra: { clasificado: true, puedeRepartir: true, puntos: null } })],
      "PUT /api/equipo/bonus": [200, { mensaje: "✅ Puntos extra guardados: +2 Fuerza, +0 Velocidad, +1 Defensa. Puedes cambiarlos hasta que empiece la siguiente ronda." }],
    });
    render(<TorneoDeEquipo />);

    expect(await screen.findByText("🎉 ¡Tu gladiador se ha clasificado! Reparte 3 puntos extra antes de que empiece la siguiente ronda.")).toBeDefined();
    expect(screen.getByText("Te quedan 3 de 3 puntos por repartir.")).toBeDefined();
    expect(stats()).toBe("Fuerza 12 · Velocidad 13 · Defensa 9");
    expect((screen.getByRole("button", { name: "Guardar los puntos extra" }) as HTMLButtonElement).disabled).toBe(true);

    await pulsar("Más Fuerza", 2);
    await pulsar("Más Defensa");
    expect(stats()).toBe("Fuerza 14 · Velocidad 13 · Defensa 10");
    await userEvent.click(screen.getByRole("button", { name: "Guardar los puntos extra" }));

    expect(servidor.cambios()).toEqual([
      { metodo: "PUT", ruta: "/api/equipo/bonus", cuerpo: { puntos: { fuerza: 2, velocidad: 0, defensa: 1 } } },
    ]);
    expect((await screen.findByRole("status")).textContent).toMatch(/^✅ Puntos extra guardados/);
  });

  it("puntos extra ya guardados: empieza con ellos y no los cuenta dos veces en la vista previa", async () => {
    // Los stats que manda el servidor ya llevan sumados los puntos extra guardados.
    const mio = gladiadorDePrueba("e1", "Lobo", { stats: { fuerza: 12, velocidad: 16, defensa: 9 } });
    servidorFalso({
      [RUTA]: [
        200,
        torneoDeEquipoDePrueba("bonus_1", {
          ...BONUS,
          gladiadores: [mio, ...GLADIADORES.slice(1)],
          misPuntosExtra: { clasificado: true, puedeRepartir: true, puntos: { fuerza: 0, velocidad: 3, defensa: 0 } },
        }),
      ],
    });
    render(<TorneoDeEquipo />);

    expect(await screen.findByText("✅ Has repartido los 3 puntos.")).toBeDefined();
    expect(stats()).toBe("Fuerza 12 · Velocidad 16 · Defensa 9");

    await pulsar("Menos Velocidad");
    await pulsar("Más Fuerza");
    expect(stats()).toBe("Fuerza 13 · Velocidad 15 · Defensa 9");
  });

  it("puntos extra, sin clasificarse: no hay nada que repartir", async () => {
    servidorFalso({ [RUTA]: [200, torneoDeEquipoDePrueba("bonus_1", BONUS)] });
    render(<TorneoDeEquipo />);

    expect(await screen.findByText("Tu gladiador no se ha clasificado: no tiene puntos extra que repartir.")).toBeDefined();
    expect(screen.queryByRole("button")).toBeNull();
    // La clasificación de la ronda que acaba de terminar sigue a la vista.
    expect(filas()).toHaveLength(4);
  });

  it("premios: la clasificación final y mi puesto", async () => {
    servidorFalso({ [RUTA]: [200, torneoDeEquipoDePrueba("premios", { ranking: ["e3", "e1", "e2", "e4"] })] });
    render(<TorneoDeEquipo />);

    const podio = within(await screen.findByRole("list", { name: "Clasificación final" })).getAllByRole("listitem");
    expect(podio.map((puesto) => puesto.textContent)).toEqual([
      "🥇 Oso (Osos)",
      "🥈 Lobo (Lobos)",
      "🥉 Hiena (Hienas)",
      " Lince (Linces)",
    ]);
    expect(screen.getByText("Tu gladiador ha quedado en el puesto 2 de 4.")).toBeDefined();
  });

  it("si la API falla, enseña el error", async () => {
    servidorFalso({ [RUTA]: [500, { mensaje: "❌ Algo ha fallado en el servidor. Avisa a los profes." }] });
    render(<TorneoDeEquipo />);

    expect((await screen.findByRole("alert")).textContent).toBe("❌ Algo ha fallado en el servidor. Avisa a los profes.");
  });
});
