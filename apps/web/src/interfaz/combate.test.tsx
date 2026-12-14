// @vitest-environment happy-dom
import type { Accion, Probabilidades, RegistroCombate, RegistroLado } from "@coliseo/motor";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Combate } from "./combate";

const PROBABILIDADES: Record<Accion, Probabilidades> = {
  atacar: { atacar: 0.7, fuerte: 0.2, defender: 0.1 },
  fuerte: { atacar: 0.25, fuerte: 0.6, defender: 0.15 },
  defender: { atacar: 0.3, fuerte: 0.15, defender: 0.55 },
};

function lado(accion: Accion, vida: number, cambios: Partial<RegistroLado> = {}): RegistroLado {
  return { accion, probabilidades: PROBABILIDADES[accion], danioRecibido: 0, vida, furia: false, fatiga: 1, ...cambios };
}

/** Tres turnos: Lobo gana por KO en el tercero. */
const REGISTRO: RegistroCombate = {
  vidaInicial: { a: 200, b: 200 },
  turnos: [
    { turno: 1, a: lado("atacar", 200), b: lado("fuerte", 120, { danioRecibido: 80 }) },
    {
      turno: 2,
      a: lado("atacar", 150, { danioRecibido: 50, fatiga: 0.8 }),
      // Su modelo prefería Fuerte (60 %), pero no se puede usar dos veces seguidas.
      b: lado("atacar", 40, { danioRecibido: 80, probabilidades: PROBABILIDADES.fuerte, furia: true }),
    },
    { turno: 3, a: lado("atacar", 150, { fatiga: 0.6 }), b: lado("defender", 0, { danioRecibido: 40, furia: true }) },
  ],
  resultado: "a",
  motivo: "ko",
};

const NOMBRES = { a: "Lobo", b: "Hiena" };
const MS = 1000;

/** El marcador de cada uno: nombre, vida y lo que hace. */
const luchador = (nombre: string) => within(screen.getByRole("group", { name: nombre }));
/** Su dibujo en la escena. */
const figura = (nombre: string) => document.querySelector<HTMLElement>(`[data-luchador="${nombre}"]`)!;
const vida = (nombre: string) => (luchador(nombre).getByRole("progressbar") as HTMLProgressElement).value;
const texto = () => screen.getByTestId("combate-texto").textContent;
const avanzar = (ms: number) => act(() => vi.advanceTimersByTime(ms));
const boton = (nombre: string) => screen.getByRole("button", { name: nombre }) as HTMLButtonElement;

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("Combate", () => {
  it("empieza en la presentación: toda la vida y ninguna acción", () => {
    render(<Combate registro={REGISTRO} nombres={NOMBRES} msPorTurno={MS} />);

    expect(texto()).toBe("Lobo contra Hiena.");
    expect(vida("Lobo")).toBe(200);
    expect(vida("Hiena")).toBe(200);
    expect(luchador("Hiena").getByText("200")).toBeDefined();
    expect(luchador("Lobo").queryByText(/Acción/)).toBeNull();
  });

  it("avanza un turno cada vez que pasa el tiempo, con la acción y la probabilidad del modelo", () => {
    render(<Combate registro={REGISTRO} nombres={NOMBRES} msPorTurno={MS} />);

    avanzar(MS - 1);
    expect(texto()).toBe("Lobo contra Hiena.");
    avanzar(1);
    expect(texto()).toBe("Turno 1: Lobo usa Atacar (70 %) y Hiena usa Fuerte (60 %). Hiena pierde 80 de vida.");
    expect(luchador("Lobo").getByText("Acción: Atacar (70 %)")).toBeDefined();
    expect(luchador("Hiena").getByText("Acción: Fuerte (60 %)")).toBeDefined();
    expect(vida("Hiena")).toBe(120);
    expect(luchador("Hiena").getByText("120")).toBeDefined();
    expect(within(figura("Hiena")).getByText("−80")).toBeDefined();

    avanzar(MS);
    expect(texto()).toMatch(/^Turno 2:/);
  });

  it("avisa de la fatiga, de la furia y de cuando el modelo quería otra acción", () => {
    render(<Combate registro={REGISTRO} nombres={NOMBRES} msPorTurno={MS} />);
    avanzar(MS);
    expect(luchador("Lobo").queryByText(/Fatiga/)).toBeNull();
    expect(luchador("Hiena").queryByText(/Furia/)).toBeNull();
    expect(luchador("Hiena").queryByText(/prefería/)).toBeNull();

    avanzar(MS);
    expect(luchador("Lobo").getByText("😮‍💨 Fatiga: golpea al 80 %.")).toBeDefined();
    expect(luchador("Hiena").getByText("🔥 Furia: le queda poca vida y pega más fuerte.")).toBeDefined();
    expect(luchador("Hiena").getByText("Su modelo prefería Fuerte, pero la fatiga no le deja repetirla.")).toBeDefined();
    expect(luchador("Lobo").queryByText(/prefería/)).toBeNull();
  });

  it("al llegar al último turno enseña el desenlace, avisa una sola vez y deja de avanzar", () => {
    const alTerminar = vi.fn();
    render(<Combate registro={REGISTRO} nombres={NOMBRES} msPorTurno={MS} alTerminar={alTerminar} />);

    avanzar(MS * 2);
    expect(screen.queryByText("🏆 Gana Lobo por KO en el turno 3.")).toBeNull();
    expect(alTerminar).not.toHaveBeenCalled();

    avanzar(MS);
    expect(texto()).toMatch(/^Turno 3:/);
    expect(screen.getByText("🏆 Gana Lobo por KO en el turno 3.")).toBeDefined();
    expect(luchador("Lobo").getByText("🏆 Gana")).toBeDefined();
    expect(luchador("Hiena").getByText("💀 KO")).toBeDefined();
    // Al acabar, el marcador dice cómo ha acabado en lugar de la última acción.
    expect(luchador("Lobo").queryByText(/Acción/)).toBeNull();
    expect(alTerminar).toHaveBeenCalledTimes(1);

    avanzar(MS * 5);
    expect(texto()).toMatch(/^Turno 3:/);
    expect(alTerminar).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: "Pausa" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Ir al final" })).toBeNull();
  });

  it("Pausa detiene el combate y Seguir lo reanuda", () => {
    render(<Combate registro={REGISTRO} nombres={NOMBRES} msPorTurno={MS} />);
    avanzar(MS);

    fireEvent.click(boton("Pausa"));
    avanzar(MS * 3);
    expect(texto()).toMatch(/^Turno 1:/);
    expect(screen.queryByRole("button", { name: "Pausa" })).toBeNull();

    fireEvent.click(boton("Seguir"));
    avanzar(MS);
    expect(texto()).toMatch(/^Turno 2:/);
  });

  it("Ir al final salta al último turno", () => {
    const alTerminar = vi.fn();
    render(<Combate registro={REGISTRO} nombres={NOMBRES} msPorTurno={MS} alTerminar={alTerminar} />);

    fireEvent.click(boton("Ir al final"));
    expect(texto()).toMatch(/^Turno 3:/);
    expect(screen.getByText("🏆 Gana Lobo por KO en el turno 3.")).toBeDefined();
    expect(alTerminar).toHaveBeenCalledTimes(1);
  });

  it("Repetir vuelve a empezar desde la presentación", () => {
    const alTerminar = vi.fn();
    render(<Combate registro={REGISTRO} nombres={NOMBRES} msPorTurno={MS} alTerminar={alTerminar} />);
    expect(screen.queryByRole("button", { name: "Repetir" })).toBeNull();

    avanzar(MS * 3);
    fireEvent.click(boton("Repetir"));
    expect(texto()).toBe("Lobo contra Hiena.");
    expect(screen.queryByText("🏆 Gana Lobo por KO en el turno 3.")).toBeNull();

    avanzar(MS);
    expect(texto()).toMatch(/^Turno 1:/);
    // Volver a verlo no es volver a terminarlo.
    avanzar(MS * 2);
    expect(alTerminar).toHaveBeenCalledTimes(1);
  });

  it("Repetir arranca el combate aunque se hubiera pausado antes de saltar al final", () => {
    render(<Combate registro={REGISTRO} nombres={NOMBRES} msPorTurno={MS} />);

    fireEvent.click(boton("Pausa"));
    fireEvent.click(boton("Ir al final"));
    fireEvent.click(boton("Repetir"));
    avanzar(MS);
    expect(texto()).toMatch(/^Turno 1:/);
  });

  it("sin controles (en la arena) no hay botones, pero avanza igual", () => {
    render(<Combate registro={REGISTRO} nombres={NOMBRES} msPorTurno={MS} controles={false} />);

    expect(screen.queryByRole("button")).toBeNull();
    avanzar(MS * 3);
    expect(screen.getByText("🏆 Gana Lobo por KO en el turno 3.")).toBeDefined();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("no enseña un contador de turnos", () => {
    render(<Combate registro={REGISTRO} nombres={NOMBRES} msPorTurno={MS} />);
    avanzar(MS);
    expect(screen.queryByText(/de 3$/)).toBeNull();
  });

  it("compacto (en la arena): notas cortas y sin «prefería»", () => {
    render(<Combate registro={REGISTRO} nombres={NOMBRES} msPorTurno={MS} controles={false} compacto />);
    avanzar(MS);
    expect(luchador("Lobo").getByText("Atacar 70 %")).toBeDefined();

    avanzar(MS);
    expect(luchador("Lobo").getByText("😮‍💨 80 %")).toBeDefined();
    expect(luchador("Hiena").getByText("🔥 Furia")).toBeDefined();
    expect(screen.queryByText(/prefería/)).toBeNull();
  });

  it("si acaba en empate, los dos marcadores lo dicen", () => {
    const empate: RegistroCombate = { ...REGISTRO, turnos: REGISTRO.turnos.slice(0, 1), resultado: "empate", motivo: "limite" };
    render(<Combate registro={empate} nombres={NOMBRES} msPorTurno={MS} />);
    avanzar(MS);
    expect(luchador("Lobo").getByText("🤝 Empate")).toBeDefined();
    expect(luchador("Hiena").getByText("🤝 Empate")).toBeDefined();
  });

  it("si se acaban los turnos, quien tiene menos vida pierde, pero no está KO", () => {
    const aLosPuntos: RegistroCombate = { ...REGISTRO, turnos: REGISTRO.turnos.slice(0, 1), resultado: "a", motivo: "limite" };
    render(<Combate registro={aLosPuntos} nombres={NOMBRES} msPorTurno={MS} />);
    avanzar(MS);
    expect(luchador("Hiena").getByText("Pierde")).toBeDefined();
    expect(luchador("Hiena").queryByText(/KO/)).toBeNull();
  });
});

describe("Combate: la escena dibujada", () => {
  const ASPECTO = {
    a: { tipo: "gladiador", arma: "hacha", armadura: "pesada", color1: "#112233", color2: "#445566", grito: "¡Auuu!" },
    b: { tipo: "leon" },
  } as const;
  const dibujo = (nombre: string) => figura(nombre).querySelector("svg.personaje")!;
  const clases = (nombre: string) => [...dibujo(nombre).classList];

  it("dibuja a cada uno con su aspecto: el gladiador con sus colores, mirando al rival, y el león", () => {
    render(<Combate registro={REGISTRO} nombres={NOMBRES} aspecto={ASPECTO} msPorTurno={MS} />);

    expect(clases("Lobo")).toContain("gladiador");
    expect(dibujo("Lobo").getAttribute("style")).toContain("--color1: #112233");
    expect(clases("Lobo")).not.toContain("personaje--izquierda");
    expect(clases("Hiena")).toContain("leon");
    expect(clases("Hiena")).toContain("personaje--izquierda");
  });

  it("sin aspecto dibuja dos gladiadores cualesquiera", () => {
    render(<Combate registro={REGISTRO} nombres={NOMBRES} msPorTurno={MS} />);
    expect(clases("Lobo")).toContain("gladiador");
    expect(clases("Hiena")).toContain("gladiador");
  });

  it("el grito de guerra sale en un bocadillo solo antes de empezar", () => {
    render(<Combate registro={REGISTRO} nombres={NOMBRES} aspecto={ASPECTO} msPorTurno={MS} />);
    expect(within(figura("Lobo")).getByText("¡Auuu!")).toBeDefined();

    avanzar(MS);
    expect(screen.queryByText("¡Auuu!")).toBeNull();
  });

  it("cada turno el dibujo hace lo que dice el registro: la acción, el golpe recibido, la furia y la fatiga", () => {
    render(<Combate registro={REGISTRO} nombres={NOMBRES} msPorTurno={MS} />);
    expect(clases("Lobo")).not.toContain("personaje--atacar");

    avanzar(MS);
    expect(clases("Lobo")).toContain("personaje--atacar");
    expect(clases("Lobo")).not.toContain("personaje--golpeado");
    expect(clases("Hiena")).toContain("personaje--fuerte");
    expect(clases("Hiena")).toContain("personaje--golpeado");

    avanzar(MS);
    expect(clases("Lobo")).toContain("personaje--cansado");
    expect(clases("Hiena")).toContain("personaje--furia");

    avanzar(MS);
    expect(clases("Hiena")).toContain("personaje--ko");
  });

  it("si se acaban los turnos, sale un cartel de «¡TIEMPO!» al final, y no antes", () => {
    const aLosPuntos: RegistroCombate = {
      ...REGISTRO,
      turnos: REGISTRO.turnos.slice(0, 2),
      resultado: "a",
      motivo: "limite",
    };
    render(<Combate registro={aLosPuntos} nombres={NOMBRES} msPorTurno={MS} />);
    avanzar(MS);
    expect(screen.queryByText("¡TIEMPO!")).toBeNull();

    avanzar(MS);
    expect(screen.getByText("¡TIEMPO!")).toBeDefined();
    expect(screen.getByText(/^⏱️ ¡Tiempo! Se acaban los 2 turnos y gana Lobo/)).toBeDefined();
  });

  it("si acaba por KO no hay cartel de tiempo", () => {
    render(<Combate registro={REGISTRO} nombres={NOMBRES} msPorTurno={MS} />);
    avanzar(MS * 3);
    expect(screen.getByText("🏆 Gana Lobo por KO en el turno 3.")).toBeDefined();
    expect(screen.queryByText("¡TIEMPO!")).toBeNull();
  });

  it("al acabar, quien gana lo celebra", () => {
    render(<Combate registro={REGISTRO} nombres={NOMBRES} msPorTurno={MS} />);
    avanzar(MS * 2);
    expect(figura("Lobo").classList.contains("luchador-gana")).toBe(false);

    avanzar(MS);
    expect(figura("Lobo").classList.contains("luchador-gana")).toBe(true);
    expect(figura("Hiena").classList.contains("luchador-gana")).toBe(false);
  });
});
