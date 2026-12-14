import { describe, expect, it } from "vitest";
import {
  crearAzar,
  MAX_TURNOS,
  REGLAS_DEL_DATASET,
  simularCombate,
  type Decisor,
  type RegistroCombate,
  type VistaTurno,
} from "../src/index";
import { gladiador, guion, leonDePrueba, seguro, siempre } from "./ayudas";

/** Decisor que elige al azar entre las tres acciones (usa el azar del combate). */
const alAzar: Decisor = (_vista, azar) => seguro(azar.elegir(["atacar", "fuerte", "defender"]));

/** Decisor que apunta lo que ve en cada turno. */
function espia(decisor: Decisor = siempre("atacar")) {
  const vistas: VistaTurno[] = [];
  const espiado: Decisor = (vista, azar) => {
    vistas.push(JSON.parse(JSON.stringify(vista)) as VistaTurno);
    return decisor(vista, azar);
  };
  return { vistas, decisor: espiado };
}

function ultimo(registro: RegistroCombate) {
  const turno = registro.turnos.at(-1);
  if (!turno) throw new Error("El combate no tiene turnos.");
  return turno;
}

describe("simularCombate: forma del registro", () => {
  const registro = simularCombate(gladiador({ id: "a" }), gladiador({ id: "b" }), { semilla: 1 });

  it("numera los turnos desde 1", () => {
    expect(registro.turnos.map((t) => t.turno)).toEqual(registro.turnos.map((_, i) => i + 1));
    expect(registro.turnos.length).toBeGreaterThan(0);
  });

  it("todos empiezan con 200 de vida", () => {
    expect(registro.vidaInicial).toEqual({ a: 200, b: 200 });
  });

  it("cada turno guarda acción, probabilidades, daño, vida, furia y fatiga de los dos", () => {
    expect(registro.turnos[0]).toEqual({
      turno: 1,
      a: {
        accion: "atacar",
        probabilidades: { atacar: 1, fuerte: 0, defender: 0 },
        danioRecibido: expect.any(Number),
        vida: expect.any(Number),
        furia: false,
        fatiga: 1,
      },
      b: {
        accion: "atacar",
        probabilidades: { atacar: 1, fuerte: 0, defender: 0 },
        danioRecibido: expect.any(Number),
        vida: expect.any(Number),
        furia: false,
        fatiga: 1,
      },
    });
  });

  it("la vida baja lo que marca el daño recibido y nunca es negativa", () => {
    let vidaA = registro.vidaInicial.a;
    let vidaB = registro.vidaInicial.b;
    for (const turno of registro.turnos) {
      vidaA = Math.max(0, vidaA - turno.a.danioRecibido);
      vidaB = Math.max(0, vidaB - turno.b.danioRecibido);
      expect(turno.a.vida).toBe(vidaA);
      expect(turno.b.vida).toBe(vidaB);
    }
  });
});

describe("simularCombate: determinismo", () => {
  const a = gladiador({ id: "a", arma: "lanza", armadura: "ligera", decisor: alAzar });
  const b = gladiador({ id: "b", arma: "hacha", armadura: "pesada", decisor: alAzar });

  it("misma semilla, mismo combate", () => {
    expect(simularCombate(a, b, { semilla: 42 })).toEqual(simularCombate(a, b, { semilla: 42 }));
  });

  it("semillas distintas, combates distintos", () => {
    expect(simularCombate(a, b, { semilla: 42 })).not.toEqual(simularCombate(a, b, { semilla: 43 }));
  });

  it("no modifica los gladiadores ni las opciones", () => {
    const opciones = { semilla: 7 };
    const copiaA = JSON.parse(JSON.stringify({ ...a, decisor: undefined })) as unknown;
    simularCombate(a, b, opciones);
    expect({ ...a, decisor: undefined }).toEqual(copiaA);
    expect(opciones).toEqual({ semilla: 7 });
  });

  it("consume el azar en orden: decisor de A, decisor de B y después los golpes", () => {
    const vistos: Array<[string, number]> = [];
    const apunta =
      (quien: string): Decisor =>
      (_vista, azar) => {
        vistos.push([quien, azar.siguiente()]);
        return seguro("defender");
      };
    simularCombate(gladiador({ decisor: apunta("a") }), gladiador({ decisor: apunta("b") }), {
      semilla: 99,
      maxTurnos: 2,
    });
    // Defender contra Defender no da golpes, así que el azar solo lo gastan los decisores.
    const azar = crearAzar(99);
    expect(vistos).toEqual([
      ["a", azar.siguiente()],
      ["b", azar.siguiente()],
      ["a", azar.siguiente()],
      ["b", azar.siguiente()],
    ]);
  });
});

describe("simularCombate: fin del combate (§4)", () => {
  it("KO: gana quien deja al rival a 0", () => {
    const registro = simularCombate(
      gladiador({ decisor: siempre("fuerte") }),
      gladiador({ decisor: siempre("defender") }),
      { semilla: 1, vidaInicial: 10 },
    );
    expect(registro.resultado).toBe("a");
    expect(registro.motivo).toBe("ko");
    expect(registro.turnos).toHaveLength(1);
    expect(ultimo(registro).b.vida).toBe(0);
    expect(ultimo(registro).a.vida).toBe(10);
  });

  it("KO de B", () => {
    const registro = simularCombate(
      gladiador({ decisor: siempre("fuerte") }),
      gladiador({ decisor: siempre("atacar") }),
      { semilla: 1, vidaInicial: 5 },
    );
    expect(registro.resultado).toBe("b");
    expect(registro.motivo).toBe("ko");
  });

  it("doble KO: si los dos llegan a 0 en el mismo turno, empate", () => {
    const registro = simularCombate(gladiador(), gladiador(), { semilla: 1, vidaInicial: 5 });
    expect(registro.resultado).toBe("empate");
    expect(registro.motivo).toBe("doble_ko");
    expect(ultimo(registro).a.vida).toBe(0);
    expect(ultimo(registro).b.vida).toBe(0);
  });

  it("un combate normal acaba por KO antes del límite", () => {
    const rapido = gladiador({
      arma: "lanza",
      armadura: "ligera",
      puntos: { fuerza: 0, velocidad: 5, defensa: 0 },
    });
    const registro = simularCombate(rapido, gladiador({ arma: "hacha" }), { semilla: 3 });
    expect(registro.resultado).toBe("a");
    expect(registro.motivo).toBe("ko");
    expect(registro.turnos.length).toBeLessThan(40);
  });

  it("límite de turnos: gana quien tiene más vida", () => {
    const registro = simularCombate(
      gladiador({ decisor: siempre("atacar") }),
      gladiador({ decisor: siempre("fuerte") }),
      { semilla: 1, maxTurnos: 1 },
    );
    expect(registro.resultado).toBe("a");
    expect(registro.motivo).toBe("limite");
    expect(registro.turnos).toHaveLength(1);
  });

  it("límite de turnos con la misma vida: empate", () => {
    const registro = simularCombate(
      gladiador({ decisor: siempre("defender") }),
      gladiador({ decisor: siempre("defender") }),
      { semilla: 1, maxTurnos: 2 },
    );
    expect(registro.resultado).toBe("empate");
    expect(registro.motivo).toBe("limite");
    expect(ultimo(registro).a.vida).toBe(200);
  });

  // 14/12/2026: de 40 a 100 turnos. Casi todos los combates acaban por KO; el límite solo
  // evita que uno muy igualado no acabe nunca (docs/logica-del-juego.md §4).
  it("por defecto el límite son 100 turnos", () => {
    expect(MAX_TURNOS).toBe(100);
    // Dos muros que casi no se hacen daño: defienden dos turnos y atacan uno.
    const muro = gladiador({
      arma: "tridente",
      armadura: "pesada",
      puntos: { fuerza: 0, velocidad: 0, defensa: 5 },
      decisor: guion(["defender", "defender", "atacar"]),
    });
    const registro = simularCombate(muro, muro, { semilla: 5 });
    const fin = ultimo(registro);
    expect(registro.turnos).toHaveLength(100);
    expect(registro.motivo).toBe("limite");
    const esperado = fin.a.vida > fin.b.vida ? "a" : fin.a.vida < fin.b.vida ? "b" : "empate";
    expect(registro.resultado).toBe(esperado);
  });

  it("con las reglas del dataset, los gladiadores tienen las stats de antes del reequilibrio", () => {
    const { decisor, vistas } = espia();
    simularCombate(gladiador({ arma: "hacha", decisor }), gladiador(), {
      semilla: 1,
      maxTurnos: 1,
      armas: REGLAS_DEL_DATASET.armas,
    });
    expect(vistas[0]?.yo.stats.fuerza).toBe(16);

    const sinTabla = espia();
    simularCombate(gladiador({ arma: "hacha", decisor: sinTabla.decisor }), gladiador(), { semilla: 1, maxTurnos: 1 });
    expect(sinTabla.vistas[0]?.yo.stats.fuerza).toBe(12);
  });

  it("rechaza opciones imposibles", () => {
    expect(() => simularCombate(gladiador(), gladiador(), { semilla: 1, vidaInicial: 0 })).toThrow();
    expect(() => simularCombate(gladiador(), gladiador(), { semilla: 1, maxTurnos: 0 })).toThrow();
    expect(() => simularCombate(gladiador(), gladiador(), { semilla: Number.NaN })).toThrow();
  });
});

describe("simularCombate: fatiga y elección de acción", () => {
  it("apunta la fatiga de cada turno", () => {
    const registro = simularCombate(gladiador(), gladiador({ decisor: guion(["defender", "fuerte"]) }), {
      semilla: 1,
      maxTurnos: 4,
    });
    expect(registro.turnos.map((t) => t.a.fatiga)).toEqual([1, 0.8, 0.6, 0.6]);
    expect(registro.turnos.map((t) => t.b.fatiga)).toEqual([1, 1, 1, 1]);
  });

  it("si el decisor pide una acción prohibida, el motor hace la siguiente más probable", () => {
    const quiereFuerte: Decisor = () => ({ atacar: 0.1, fuerte: 0.7, defender: 0.2 });
    const registro = simularCombate(gladiador({ decisor: quiereFuerte }), gladiador(), {
      semilla: 1,
      maxTurnos: 4,
    });
    expect(registro.turnos.map((t) => t.a.accion)).toEqual(["fuerte", "defender", "fuerte", "defender"]);
    // Las probabilidades del registro son las que dio el decisor, no las corregidas.
    expect(registro.turnos[1]?.a.probabilidades).toEqual({ atacar: 0.1, fuerte: 0.7, defender: 0.2 });
  });

  it("Defender dos veces seguidas y a la tercera, otra acción", () => {
    const registro = simularCombate(gladiador({ decisor: siempre("defender") }), gladiador(), {
      semilla: 1,
      maxTurnos: 4,
    });
    expect(registro.turnos.map((t) => t.a.accion)).toEqual(["defender", "defender", "atacar", "defender"]);
    expect(registro.turnos.map((t) => t.a.fatiga)).toEqual([1, 0.8, 1, 1]);
  });
});

describe("simularCombate: furia (§3.5)", () => {
  it("se activa al empezar un turno con menos del 25 % de la vida inicial", () => {
    const registro = simularCombate(
      gladiador({ arma: "lanza", armadura: "ligera" }),
      gladiador({ arma: "hacha", armadura: "ligera" }),
      { semilla: 11 },
    );
    let vidaA = registro.vidaInicial.a;
    let vidaB = registro.vidaInicial.b;
    let huboFuria = false;
    for (const turno of registro.turnos) {
      expect(turno.a.furia).toBe(vidaA < 50);
      expect(turno.b.furia).toBe(vidaB < 50);
      huboFuria ||= turno.a.furia || turno.b.furia;
      vidaA = turno.a.vida;
      vidaB = turno.b.vida;
    }
    expect(huboFuria).toBe(true);
  });

  it("con media vida inicial, el umbral es el 25 % de esa vida", () => {
    const registro = simularCombate(gladiador(), gladiador(), { semilla: 2, vidaInicial: 100 });
    let vidaA = 100;
    for (const turno of registro.turnos) {
      expect(turno.a.furia).toBe(vidaA < 25);
      vidaA = turno.a.vida;
    }
  });
});

describe("simularCombate: lo que ve el decisor", () => {
  it("en el turno 1 ve los stats, el equipo, la vida al 100 % y ninguna acción anterior", () => {
    const yo = espia();
    simularCombate(
      gladiador({
        arma: "hacha",
        armadura: "ligera",
        puntos: { fuerza: 2, velocidad: 3, defensa: 0 },
        decisor: yo.decisor,
      }),
      gladiador({ arma: "tridente", armadura: "pesada" }),
      { semilla: 1, maxTurnos: 1 },
    );
    expect(yo.vistas[0]).toEqual({
      turno: 1,
      yo: {
        arma: "hacha",
        armadura: "ligera",
        stats: { fuerza: 14, velocidad: 16, defensa: 3 },
        vidaPct: 100,
        esLeon: false,
        ultimas: [],
      },
      rival: {
        arma: "tridente",
        armadura: "pesada",
        stats: { fuerza: 11, velocidad: 3, defensa: 22 },
        vidaPct: 100,
        esLeon: false,
        ultimas: [],
      },
    });
  });

  it("B ve lo mismo desde su lado", () => {
    const b = espia();
    simularCombate(gladiador({ arma: "hacha" }), gladiador({ arma: "lanza", decisor: b.decisor }), {
      semilla: 1,
      maxTurnos: 1,
    });
    expect(b.vistas[0]?.yo.arma).toBe("lanza");
    expect(b.vistas[0]?.rival.arma).toBe("hacha");
  });

  it("después ve las acciones anteriores (la más reciente primero) y el % de vida", () => {
    const yo = espia(guion(["atacar", "fuerte", "defender", "atacar"]));
    const registro = simularCombate(
      gladiador({ decisor: yo.decisor }),
      gladiador({ decisor: guion(["defender", "atacar", "fuerte", "atacar"]) }),
      { semilla: 4, maxTurnos: 4 },
    );
    const cuarta = yo.vistas[3];
    expect(cuarta?.turno).toBe(4);
    expect(cuarta?.yo.ultimas).toEqual(["defender", "fuerte", "atacar"]);
    expect(cuarta?.rival.ultimas).toEqual(["fuerte", "atacar", "defender"]);
    const tercerTurno = registro.turnos[2];
    expect(cuarta?.yo.vidaPct).toBe(((tercerTurno?.a.vida ?? 0) / 200) * 100);
    expect(cuarta?.rival.vidaPct).toBe(((tercerTurno?.b.vida ?? 0) / 200) * 100);
  });

  it("los dos deciden a la vez: ninguno ve la acción del otro en ese turno", () => {
    const a = espia(siempre("fuerte"));
    const b = espia(siempre("defender"));
    simularCombate(gladiador({ decisor: a.decisor }), gladiador({ decisor: b.decisor }), {
      semilla: 1,
      maxTurnos: 1,
    });
    expect(a.vistas[0]?.rival.ultimas).toEqual([]);
    expect(b.vistas[0]?.rival.ultimas).toEqual([]);
  });
});

describe("simularCombate: el león (§6)", () => {
  it("tiene 1,5 veces la vida de un gladiador", () => {
    expect(simularCombate(gladiador(), leonDePrueba(), { semilla: 1 }).vidaInicial).toEqual({
      a: 200,
      b: 300,
    });
    expect(
      simularCombate(leonDePrueba(), gladiador(), { semilla: 1, vidaInicial: 100 }).vidaInicial,
    ).toEqual({ a: 150, b: 100 });
  });

  it("el rival lo ve como león, sin arma ni armadura y con sus stats", () => {
    const yo = espia();
    simularCombate(gladiador({ decisor: yo.decisor }), leonDePrueba(), { semilla: 1, maxTurnos: 1 });
    expect(yo.vistas[0]?.rival).toEqual({
      arma: null,
      armadura: null,
      stats: { fuerza: 12, velocidad: 10, defensa: 6 },
      vidaPct: 100,
      esLeon: true,
      ultimas: [],
    });
    expect(yo.vistas[0]?.yo.esLeon).toBe(false);
  });

  it("su % de vida se calcula sobre su propia vida", () => {
    const yo = espia(siempre("atacar"));
    const registro = simularCombate(
      gladiador({ decisor: yo.decisor }),
      leonDePrueba(siempre("fuerte")),
      { semilla: 1, maxTurnos: 2 },
    );
    const vidaLeon = registro.turnos[0]?.b.vida ?? 0;
    expect(vidaLeon).toBeLessThan(300);
    expect(yo.vistas[1]?.rival.vidaPct).toBe((vidaLeon / 300) * 100);
  });

  it("pega el doble de fuerte", () => {
    // Fuerte del león contra Defender, Defensa 8: (4 + 1,2 · 12) × 1,25 × 2 × 0,84 = 38,6 ± 15 %.
    const registro = simularCombate(
      gladiador({ decisor: siempre("defender") }),
      leonDePrueba(siempre("fuerte")),
      { semilla: 1, maxTurnos: 1 },
    );
    const danio = registro.turnos[0]?.a.danioRecibido ?? 0;
    expect(danio).toBeGreaterThanOrEqual(32);
    expect(danio).toBeLessThanOrEqual(45);
  });

  it("con las reglas del dataset pega como antes: un 30 % más fuerte", () => {
    // (4 + 1,2 · 12) × 1,25 × 1,3 × 0,84 = 25,1 ± 15 %.
    const registro = simularCombate(
      gladiador({ decisor: siempre("defender") }),
      leonDePrueba(siempre("fuerte")),
      { semilla: 1, maxTurnos: 1, danioLeon: REGLAS_DEL_DATASET.danioLeon },
    );
    const danio = registro.turnos[0]?.a.danioRecibido ?? 0;
    expect(danio).toBeGreaterThanOrEqual(21);
    expect(danio).toBeLessThanOrEqual(29);
  });
});
