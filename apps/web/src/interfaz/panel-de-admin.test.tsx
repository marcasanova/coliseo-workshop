// @vitest-environment happy-dom
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { confirmar } from "./navegar";
import { PanelDeAdmin } from "./panel-de-admin";
import { rondaDePrueba, servidorFalso, torneoDePrueba } from "./pruebas";
import type { DatosDelTorneo, EquipoDeAdmin, ModeloDeAdmin } from "./tipos";

vi.mock("./navegar", () => ({ irA: vi.fn(), confirmar: vi.fn(() => true) }));

const equipo = (id: string, nombre: string, cambios: Partial<EquipoDeAdmin> = {}): EquipoDeAdmin => ({
  id,
  nombre,
  codigo: null,
  creadoEn: "2026-12-16T09:00:00.000Z",
  modelos: 0,
  modeloActivo: null,
  forja: null,
  combatesDeSparring: 0,
  ...cambios,
});

const EQUIPOS = [
  equipo("e1", "Lobos", {
    modelos: 2,
    modeloActivo: { numero: 2, nombre: "bosque" },
    forja: { nombre: "Lobo", arma: "hacha", armadura: "pesada" },
    combatesDeSparring: 5,
    codigo: "LOBO-1234",
  }),
  equipo("e2", "Hienas"),
];

const modelo = (id: string, equipoNombre: string, numero: number, nota: number | null, activo: boolean): ModeloDeAdmin => ({
  id,
  equipoId: `e-${equipoNombre}`,
  equipo: equipoNombre,
  numero,
  nombre: `modelo-${id}`,
  algoritmo: "bosque",
  nombreAlgoritmo: "Random Forest",
  aciertoNotebook: 0.5,
  notaTestOculto: nota,
  creadoEn: "2026-12-16T09:42:00.000Z",
  activo,
});

const MODELOS = [modelo("m2", "Lobos", 2, 0.523, true), modelo("m1", "Lobos", 1, 0.41, false), modelo("m3", "Hienas", 1, null, true)];

function servidor(torneo: DatosDelTorneo, otras: Parameters<typeof servidorFalso>[0] = {}) {
  return servidorFalso({
    "GET /api/admin/torneo": [200, torneo],
    "GET /api/admin/equipos": [200, { equipos: EQUIPOS, mensaje: "👥 Hay 2 equipos." }],
    "GET /api/admin/modelos": [200, { modelos: MODELOS, mensaje: "📚 Hay 3 modelos." }],
    ...otras,
  });
}

const enEntrenamiento = (cambios: Partial<DatosDelTorneo> = {}) =>
  torneoDePrueba("entrenamiento", {
    plan: [],
    gladiadores: [],
    siguiente: { accion: "fase", fase: "mercado_cerrado" },
    mensaje: "🏋️ Entrenamiento: los equipos preparan su gladiador.",
    ...cambios,
  });

const celdas = (tabla: string) =>
  within(screen.getByRole("table", { name: tabla }))
    .getAllByRole("row")
    .slice(1)
    .map((fila) => within(fila).getAllByRole("cell").map((celda) => celda.textContent));

beforeEach(() => {
  vi.mocked(confirmar).mockReset().mockReturnValue(true);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("PanelDeAdmin: el taller", () => {
  it("enseña la fase, cómo va el taller y el botón de lo que toca", async () => {
    servidor(enEntrenamiento());
    render(<PanelDeAdmin />);

    expect(await screen.findByText("🏋️ Entrenamiento: los equipos preparan su gladiador.")).toBeDefined();
    expect(screen.getByText("Entrenamiento", { selector: "strong" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Cerrar el mercado" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Volver a: Preparación" })).toBeDefined();
  });

  it("explica qué es la pantalla del proyector y la abre en otra pestaña", async () => {
    servidor(enEntrenamiento());
    render(<PanelDeAdmin />);

    const enlace = await screen.findByRole("link", { name: "Abrir la pantalla del proyector" });
    expect(enlace.getAttribute("href")).toBe("/arena");
    expect(enlace.getAttribute("target")).toBe("_blank");
    expect(screen.getByText(/la pantalla que ve la clase/)).toBeDefined();
  });

  it("cambiar de fase: pregunta antes, manda la fase y enseña lo que responde la API", async () => {
    const api = servidor(enEntrenamiento(), {
      "PUT /api/admin/fase": [200, { fase: "mercado_cerrado", mensaje: "🔒 Mercado cerrado. Sin forjar (llevan el equipo por defecto): Hienas." }],
    });
    render(<PanelDeAdmin />);

    await userEvent.click(await screen.findByRole("button", { name: "Cerrar el mercado" }));

    expect(vi.mocked(confirmar).mock.calls[0]?.[0]).toMatch(/^¿Cerrar el mercado\?/);
    expect(api.cambios()).toEqual([{ metodo: "PUT", ruta: "/api/admin/fase", cuerpo: { fase: "mercado_cerrado" } }]);
    expect((await screen.findByRole("status")).textContent).toBe(
      "🔒 Mercado cerrado. Sin forjar (llevan el equipo por defecto): Hienas.",
    );
  });

  it("si se dice que no a la pregunta, no se hace nada", async () => {
    vi.mocked(confirmar).mockReturnValue(false);
    const api = servidor(enEntrenamiento());
    render(<PanelDeAdmin />);

    await userEvent.click(await screen.findByRole("button", { name: "Cerrar el mercado" }));
    expect(confirmar).toHaveBeenCalledTimes(1);
    expect(api.cambios()).toEqual([]);
  });

  it("después de cambiar algo vuelve a pedir el estado: el botón pasa a ser el siguiente", async () => {
    const api = servidor(enEntrenamiento(), {
      "PUT /api/admin/fase": [200, { fase: "mercado_cerrado", mensaje: "🔒 Mercado cerrado." }],
    });
    render(<PanelDeAdmin />);

    const boton = await screen.findByRole("button", { name: "Cerrar el mercado" });
    api.responder("GET /api/admin/torneo", [200, torneoDePrueba("mercado_cerrado", { siguiente: { accion: "fase", fase: "ronda_1" } })]);
    await userEvent.click(boton);

    expect(await screen.findByRole("button", { name: "Empezar la Ronda 1" })).toBeDefined();
    expect(screen.queryByRole("button", { name: "Cerrar el mercado" })).toBeNull();
    expect(screen.getByRole("button", { name: "Volver a: Entrenamiento" })).toBeDefined();
  });

  it("volver a la fase anterior: pregunta y manda esa fase", async () => {
    const api = servidor(enEntrenamiento(), {
      "PUT /api/admin/fase": [200, { fase: "preparacion", mensaje: "✅ Fase: «Preparación»." }],
    });
    render(<PanelDeAdmin />);

    await userEvent.click(await screen.findByRole("button", { name: "Volver a: Preparación" }));
    expect(vi.mocked(confirmar).mock.calls[0]?.[0]).toMatch(/^¿Volver a «Preparación»\?/);
    expect(api.cambios()).toEqual([{ metodo: "PUT", ruta: "/api/admin/fase", cuerpo: { fase: "preparacion" } }]);
  });

  it("lanzar una subronda: manda su número, sin preguntar", async () => {
    const api = servidor(
      torneoDePrueba("ronda_1", { ronda: rondaDePrueba(), siguiente: { accion: "subronda", subronda: 2 } }),
      { "POST /api/admin/torneo/subronda": [201, { mensaje: "⚔️ Ronda 1, subronda 2 de 3: 2 combates jugados." }] },
    );
    render(<PanelDeAdmin />);

    await userEvent.click(await screen.findByRole("button", { name: "Lanzar la subronda 2" }));

    expect(confirmar).not.toHaveBeenCalled();
    expect(api.cambios()).toEqual([{ metodo: "POST", ruta: "/api/admin/torneo/subronda", cuerpo: { subronda: 2 } }]);
    expect((await screen.findByRole("status")).textContent).toBe("⚔️ Ronda 1, subronda 2 de 3: 2 combates jugados.");
    // Con el torneo empezado no hay vuelta atrás.
    expect(screen.queryByRole("button", { name: /^Volver a/ })).toBeNull();
  });

  it("lanzar un desempate: manda su número de tanda", async () => {
    const api = servidor(
      torneoDePrueba("ronda_1", {
        ronda: rondaDePrueba({ subrondasJugadas: 3, completa: true, desempatesPendientes: [["e1", "e2"]] }),
        siguiente: { accion: "desempate", tanda: 1 },
      }),
      { "POST /api/admin/torneo/desempate": [201, { mensaje: "⚔️ Desempate jugado." }] },
    );
    render(<PanelDeAdmin />);

    await userEvent.click(await screen.findByRole("button", { name: "Lanzar el desempate 1" }));
    expect(api.cambios()).toEqual([{ metodo: "POST", ruta: "/api/admin/torneo/desempate", cuerpo: { tanda: 1 } }]);
  });

  it("si la API dice que no, enseña el error", async () => {
    servidor(enEntrenamiento(), {
      "PUT /api/admin/fase": [409, { mensaje: "❌ Hacen falta al menos 2 equipos para cerrar el mercado y jugar el torneo." }],
    });
    render(<PanelDeAdmin />);

    await userEvent.click(await screen.findByRole("button", { name: "Cerrar el mercado" }));
    expect((await screen.findByRole("alert")).textContent).toBe(
      "❌ Hacen falta al menos 2 equipos para cerrar el mercado y jugar el torneo.",
    );
  });

  it("en los premios ya no queda ningún paso", async () => {
    servidor(torneoDePrueba("premios", { ranking: ["e3", "e1", "e2", "e4"], siguiente: null }));
    render(<PanelDeAdmin />);

    expect(await screen.findByText("El taller ha terminado: no queda ningún paso.")).toBeDefined();
    const podio = within(screen.getByRole("list", { name: "Clasificación final" })).getAllByRole("listitem");
    expect(podio[0]?.textContent).toBe("🥇 Oso (Osos)");
  });
});

describe("PanelDeAdmin: el torneo", () => {
  it("durante una ronda: clasificación y resultados de la última subronda", async () => {
    servidor(torneoDePrueba("ronda_1", { ronda: rondaDePrueba(), siguiente: { accion: "subronda", subronda: 2 } }));
    render(<PanelDeAdmin />);

    expect(await screen.findByRole("heading", { name: "Ronda 1: subronda 1 de 3" })).toBeDefined();
    expect(celdas("Clasificación")[0]).toEqual(["1", "Oso", "Osos", "3", "1", "0", "0"]);
    expect(within(screen.getByRole("list", { name: "Resultados" })).getAllByRole("listitem")).toHaveLength(2);
  });

  it("en los puntos extra: quién ha repartido ya y quién no", async () => {
    servidor(
      torneoDePrueba("bonus_1", {
        ronda: rondaDePrueba({ subrondasJugadas: 3, completa: true }),
        puntosExtra: {
          porRepartir: 3,
          clasificados: ["e3", "e1"],
          repartidos: [{ equipoId: "e1", puntos: { fuerza: 2, velocidad: 0, defensa: 1 }, automatico: false }],
        },
        siguiente: { accion: "fase", fase: "final" },
      }),
    );
    render(<PanelDeAdmin />);

    const lista = within(await screen.findByRole("list", { name: "Puntos extra" })).getAllByRole("listitem");
    expect(lista.map((uno) => uno.textContent)).toEqual([
      "Oso (Osos): todavía no ha repartido.",
      "Lobo (Lobos): +2 Fuerza, +0 Velocidad, +1 Defensa.",
    ]);
  });

  it("con el mercado cerrado: los gladiadores congelados, avisando de los que van por defecto", async () => {
    const torneo = torneoDePrueba("mercado_cerrado", { siguiente: { accion: "fase", fase: "ronda_1" } });
    torneo.gladiadores = torneo.gladiadores.map((gladiador) =>
      gladiador.equipoId === "e2"
        ? { ...gladiador, modeloPorDefecto: true, forjaPorDefecto: true, modelo: { numero: null, nombre: "Modelo de reserva" } }
        : gladiador,
    );
    servidor(torneo);
    render(<PanelDeAdmin />);

    await screen.findByRole("table", { name: "Gladiadores" });
    expect(celdas("Gladiadores").slice(0, 2)).toEqual([
      ["Lobo", "Lobos", "Espada, media", "12 / 13 / 9", "#1 arbolito", ""],
      ["Hiena", "Hienas", "Espada, media", "12 / 13 / 9", "Modelo de reserva", "Modelo de reserva · Forja por defecto"],
    ]);
  });
});

describe("PanelDeAdmin: los equipos", () => {
  it("lista los equipos con su código, oculto, y lo que lleva hecho cada uno", async () => {
    servidor(enEntrenamiento());
    render(<PanelDeAdmin />);

    await screen.findByRole("table", { name: "Equipos" });
    expect(celdas("Equipos").map((fila) => fila.slice(0, 6))).toEqual([
      ["Lobos", "•••••••• Ver Copiar", "2", "#2 bosque", "Lobo (hacha, pesada)", "5"],
      ["Hienas", "—", "0", "—", "—", "0"],
    ]);
    // Por si se proyecta el panel sin querer: el código no se ve hasta pulsar «Ver».
    expect(screen.queryByText("LOBO-1234")).toBeNull();
    // Un equipo sin código (creado antes de guardarlos) no tiene nada que copiar.
    expect(screen.queryByRole("button", { name: "Copiar el código de Hienas" })).toBeNull();
  });

  it("«Ver» enseña el código y «Ocultar» lo vuelve a esconder", async () => {
    servidor(enEntrenamiento());
    render(<PanelDeAdmin />);

    await userEvent.click(await screen.findByRole("button", { name: "Ver el código de Lobos" }));
    expect(celdas("Equipos")[0]?.[1]).toBe("LOBO-1234 Ocultar Copiar");

    await userEvent.click(screen.getByRole("button", { name: "Ocultar el código de Lobos" }));
    expect(celdas("Equipos")[0]?.[1]).toBe("•••••••• Ver Copiar");
    expect(screen.queryByText("LOBO-1234")).toBeNull();
  });

  it("copiar el código de un equipo: lo pone en el portapapeles y lo confirma", async () => {
    const escribir = vi.fn(() => Promise.resolve());
    vi.stubGlobal("navigator", { clipboard: { writeText: escribir } });
    servidor(enEntrenamiento());
    render(<PanelDeAdmin />);

    const boton = await screen.findByRole("button", { name: "Copiar el código de Lobos" });
    await userEvent.click(boton);

    expect(escribir).toHaveBeenCalledWith("LOBO-1234");
    await waitFor(() => expect(boton.textContent).toBe("Copiado"));
    // Se copia sin enseñarlo.
    expect(screen.queryByText("LOBO-1234")).toBeNull();
  });

  it("si no se puede copiar, lo dice en el botón", async () => {
    vi.stubGlobal("navigator", { clipboard: { writeText: () => Promise.reject(new Error("sin permiso")) } });
    servidor(enEntrenamiento());
    render(<PanelDeAdmin />);

    const boton = await screen.findByRole("button", { name: "Copiar el código de Lobos" });
    await userEvent.click(boton);
    await waitFor(() => expect(boton.textContent).toBe("No se ha podido copiar"));
  });

  it("crear un equipo: manda el nombre y enseña el código", async () => {
    const api = servidor(enEntrenamiento(), {
      "POST /api/admin/equipos": [
        201,
        { equipo: { id: "e9", nombre: "Osos", codigo: "OSO-4321" }, mensaje: "✅ Equipo «Osos» creado. Su código es OSO-4321." },
      ],
    });
    render(<PanelDeAdmin />);

    const nombre = await screen.findByLabelText("Nombre del equipo nuevo");
    await userEvent.type(nombre, "Osos");
    await userEvent.click(screen.getByRole("button", { name: "Crear equipo" }));

    expect(api.cambios()).toEqual([{ metodo: "POST", ruta: "/api/admin/equipos", cuerpo: { nombre: "Osos" } }]);
    expect((await screen.findByRole("status")).textContent).toMatch(/Su código es OSO-4321/);
    // Listo para escribir el siguiente.
    await waitFor(() => expect((nombre as HTMLInputElement).value).toBe(""));
  });

  it("si se escribe el nombre siguiente mientras la lista se recarga, no lo borra", async () => {
    const api = servidor(enEntrenamiento(), {
      "POST /api/admin/equipos": [201, { equipo: { id: "e9", nombre: "Osos", codigo: "OSO-4321" }, mensaje: "✅ Equipo «Osos» creado." }],
    });
    render(<PanelDeAdmin />);
    const nombre = (await screen.findByLabelText("Nombre del equipo nuevo")) as HTMLInputElement;
    await userEvent.type(nombre, "Osos");

    // La lista de equipos tarda en volver a llegar después de crear el equipo.
    let soltar = () => {};
    const espera = new Promise<void>((resolver) => (soltar = resolver));
    api.responder("GET /api/admin/equipos", async () => {
      await espera;
      return [200, { equipos: [] }];
    });
    await userEvent.click(screen.getByRole("button", { name: "Crear equipo" }));
    await screen.findByRole("status");

    // Con el aviso ya a la vista, el profe escribe el equipo siguiente sin esperar.
    await userEvent.clear(nombre);
    await userEvent.type(nombre, "Linces");
    await act(async () => {
      soltar();
      await new Promise((resolver) => setTimeout(resolver, 20));
    });

    expect(nombre.value).toBe("Linces");
  });

  it("si no se puede crear, enseña el error y deja el nombre para corregirlo", async () => {
    servidor(enEntrenamiento(), {
      "POST /api/admin/equipos": [409, { mensaje: "❌ Ya hay un equipo que se llama «Lobos»." }],
    });
    render(<PanelDeAdmin />);

    const nombre = await screen.findByLabelText("Nombre del equipo nuevo");
    await userEvent.type(nombre, "Lobos");
    await userEvent.click(screen.getByRole("button", { name: "Crear equipo" }));

    expect((await screen.findByRole("alert")).textContent).toBe("❌ Ya hay un equipo que se llama «Lobos».");
    expect((nombre as HTMLInputElement).value).toBe("Lobos");
  });

  it("código nuevo: pregunta, lo pide y la lista enseña el nuevo", async () => {
    const api = servidor(enEntrenamiento(), {
      "POST /api/admin/equipos/e1/codigo": [
        200,
        { equipo: { id: "e1", nombre: "Lobos", codigo: "LOBO-9999" }, mensaje: "✅ Código nuevo de «Lobos»: LOBO-9999. El anterior ya no vale." },
      ],
    });
    render(<PanelDeAdmin />);
    const boton = await screen.findByRole("button", { name: "Código nuevo para Lobos" });
    api.responder("GET /api/admin/equipos", [200, { equipos: [{ ...EQUIPOS[0], codigo: "LOBO-9999" }, EQUIPOS[1]], mensaje: "👥 Hay 2 equipos." }]);

    await userEvent.click(boton);

    expect(confirmar).toHaveBeenCalledWith("¿Dar un código nuevo a «Lobos»? El que tienen ahora dejará de valer.");
    expect(api.cambios()).toEqual([{ metodo: "POST", ruta: "/api/admin/equipos/e1/codigo", cuerpo: undefined }]);
    await userEvent.click(await screen.findByRole("button", { name: "Ver el código de Lobos" }));
    await waitFor(() => expect(celdas("Equipos")[0]?.[1]).toBe("LOBO-9999 Ocultar Copiar"));
  });

  it("borrar un equipo: pregunta y lo borra", async () => {
    const api = servidor(enEntrenamiento(), {
      "DELETE /api/admin/equipos/e2": [200, { mensaje: "🗑️ Equipo «Hienas» borrado." }],
    });
    render(<PanelDeAdmin />);

    await userEvent.click(await screen.findByRole("button", { name: "Borrar el equipo Hienas" }));

    expect(confirmar).toHaveBeenCalledWith("¿Borrar el equipo «Hienas»? Se borran también sus modelos, su forja y su sparring.");
    expect(api.cambios()).toEqual([{ metodo: "DELETE", ruta: "/api/admin/equipos/e2", cuerpo: undefined }]);
    expect((await screen.findByRole("status")).textContent).toBe("🗑️ Equipo «Hienas» borrado.");
  });

  it("sin confirmar no se borra ni se cambia el código", async () => {
    vi.mocked(confirmar).mockReturnValue(false);
    const api = servidor(enEntrenamiento());
    render(<PanelDeAdmin />);

    await userEvent.click(await screen.findByRole("button", { name: "Borrar el equipo Hienas" }));
    await userEvent.click(screen.getByRole("button", { name: "Código nuevo para Lobos" }));
    expect(api.cambios()).toEqual([]);
  });
});

describe("PanelDeAdmin: los modelos", () => {
  it("lista todos los modelos con sus notas, en el orden que da la API", async () => {
    servidor(enEntrenamiento());
    render(<PanelDeAdmin />);

    await screen.findByRole("table", { name: "Modelos" });
    expect(celdas("Modelos")).toEqual([
      ["Lobos", "#2", "modelo-m2", "Random Forest", "50 %", "52 %", "✅"],
      ["Lobos", "#1", "modelo-m1", "Random Forest", "50 %", "41 %", ""],
      ["Hienas", "#1", "modelo-m3", "Random Forest", "50 %", "—", "✅"],
    ]);
  });

  it("recalcular las notas: lo pide sin preguntar, enseña lo que responde la API y recarga la lista", async () => {
    const api = servidor(enEntrenamiento(), {
      "POST /api/admin/modelos/notas": [
        200,
        { modelos: 3, filas: 10448, mensaje: "✅ Notas recalculadas: 3 modelos, con un test oculto de 10448 filas." },
      ],
    });
    render(<PanelDeAdmin />);
    const boton = await screen.findByRole("button", { name: "Recalcular las notas" });
    const pedidasAntes = api.llamadas.filter((llamada) => llamada.ruta === "/api/admin/modelos").length;

    await userEvent.click(boton);

    expect(confirmar).not.toHaveBeenCalled();
    expect(api.cambios()).toEqual([{ metodo: "POST", ruta: "/api/admin/modelos/notas", cuerpo: undefined }]);
    expect((await screen.findByRole("status")).textContent).toBe(
      "✅ Notas recalculadas: 3 modelos, con un test oculto de 10448 filas.",
    );
    expect(api.llamadas.filter((llamada) => llamada.ruta === "/api/admin/modelos").length).toBeGreaterThan(pedidasAntes);
  });

  it("si no hay test oculto, enseña el error", async () => {
    servidor(enEntrenamiento(), {
      "POST /api/admin/modelos/notas": [
        409,
        { mensaje: "❌ Todavía no hay test oculto en el almacén. Súbelo y vuelve a pulsar el botón." },
      ],
    });
    render(<PanelDeAdmin />);

    await userEvent.click(await screen.findByRole("button", { name: "Recalcular las notas" }));
    expect((await screen.findByRole("alert")).textContent).toBe(
      "❌ Todavía no hay test oculto en el almacén. Súbelo y vuelve a pulsar el botón.",
    );
  });

  it("el botón está aunque no haya modelos, para comprobar que el test oculto está subido", async () => {
    servidor(enEntrenamiento(), { "GET /api/admin/modelos": [200, { modelos: [], mensaje: "📚 Hay 0 modelos." }] });
    render(<PanelDeAdmin />);

    expect(await screen.findByText("Todavía no ha llegado ningún modelo.")).toBeDefined();
    expect(screen.getByRole("button", { name: "Recalcular las notas" })).toBeDefined();
  });
});

describe("PanelDeAdmin: reiniciar", () => {
  it("reiniciar solo el torneo: pregunta y lo manda, sin tocar equipos ni modelos", async () => {
    const api = servidor(enEntrenamiento(), {
      "POST /api/admin/reiniciar": [200, { fase: "mercado_cerrado", gladiadores: 5, mensaje: "♻️ Torneo reiniciado." }],
    });
    render(<PanelDeAdmin />);

    await userEvent.click(await screen.findByRole("button", { name: "Reiniciar solo el torneo" }));

    expect(vi.mocked(confirmar).mock.calls[0]?.[0]).toMatch(/^¿Reiniciar solo el torneo\?/);
    expect(api.cambios()).toEqual([{ metodo: "POST", ruta: "/api/admin/reiniciar", cuerpo: { soloTorneo: true } }]);
    expect((await screen.findByRole("status")).textContent).toBe("♻️ Torneo reiniciado.");
  });

  it("reiniciar conservando los equipos: pregunta y lo manda", async () => {
    const api = servidor(enEntrenamiento(), {
      "POST /api/admin/reiniciar": [200, { fase: "preparacion", equipos: 2, mensaje: "♻️ Taller reiniciado." }],
    });
    render(<PanelDeAdmin />);

    await userEvent.click(await screen.findByRole("button", { name: "Reiniciar conservando los equipos" }));

    expect(vi.mocked(confirmar).mock.calls[0]?.[0]).toMatch(/^¿Reiniciar el taller\? .*Los equipos y sus códigos se conservan\.$/);
    expect(api.cambios()).toEqual([{ metodo: "POST", ruta: "/api/admin/reiniciar", cuerpo: { conservarEquipos: true } }]);
    expect((await screen.findByRole("status")).textContent).toBe("♻️ Taller reiniciado.");
  });

  it("reiniciar borrando los equipos: pregunta y lo manda", async () => {
    const api = servidor(enEntrenamiento(), {
      "POST /api/admin/reiniciar": [200, { fase: "preparacion", equipos: 0, mensaje: "♻️ Taller reiniciado. También se han borrado los equipos." }],
    });
    render(<PanelDeAdmin />);

    await userEvent.click(await screen.findByRole("button", { name: "Reiniciar y borrar los equipos" }));

    expect(vi.mocked(confirmar).mock.calls[0]?.[0]).toMatch(/^¿Reiniciar el taller\? .*También se borran los equipos y sus códigos\.$/);
    expect(api.cambios()).toEqual([{ metodo: "POST", ruta: "/api/admin/reiniciar", cuerpo: { conservarEquipos: false } }]);
  });

  it("si el reinicio falla, enseña el error", async () => {
    servidor(enEntrenamiento(), { "POST /api/admin/reiniciar": [500, { mensaje: "❌ Algo ha fallado en el servidor." }] });
    render(<PanelDeAdmin />);

    await userEvent.click(await screen.findByRole("button", { name: "Reiniciar y borrar los equipos" }));
    expect((await screen.findByRole("alert")).textContent).toBe("❌ Algo ha fallado en el servidor.");
  });

  it("sin confirmar no se reinicia", async () => {
    vi.mocked(confirmar).mockReturnValue(false);
    const api = servidor(enEntrenamiento());
    render(<PanelDeAdmin />);

    await userEvent.click(await screen.findByRole("button", { name: "Reiniciar y borrar los equipos" }));
    expect(api.cambios()).toEqual([]);
  });
});
