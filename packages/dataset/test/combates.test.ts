import {
  construirEntradas,
  LEON,
  personalidad,
  REGLAS_DEL_DATASET,
  simularCombate,
  type Accion,
  type Gladiador,
  type VistaTurno,
} from "@coliseo/motor";
import { describe, expect, it } from "vitest";
import type { FilaLimpia } from "../src/columnas";
import { crearLeon, jugarCombate, type Combate } from "../src/combates";

function gladiador(id: string, cambios: Partial<Gladiador> = {}): Gladiador {
  return {
    id,
    nombre: `Gladiador ${id}`,
    arma: "espada",
    armadura: "media",
    puntos: { fuerza: 2, velocidad: 2, defensa: 1 },
    decisor: personalidad("calculador"),
    ...cambios,
  };
}

const DUELO: Combate = {
  id: 7,
  arena: "Capua",
  fecha: "2025-03-14",
  semilla: 123,
  a: gladiador("a", { arma: "lanza", armadura: "ligera", decisor: personalidad("agresivo") }),
  b: gladiador("b", { arma: "hacha", armadura: "pesada", decisor: personalidad("bruto") }),
};

const CONTRA_LEON: Combate = { ...DUELO, id: 8, semilla: 456, b: crearLeon() };

/** Envuelve el decisor de un gladiador para apuntar lo que ve en cada turno. */
function espiar(g: Gladiador, vistas: VistaTurno[]): Gladiador {
  return {
    ...g,
    decisor: (vista, azar) => {
      vistas.push(vista);
      return g.decisor(vista, azar);
    },
  };
}

/** Lo que vería un gladiador si solo tuviera la fila del CSV. */
function vistaDeFila(f: FilaLimpia): VistaTurno {
  const acciones = (...lista: (Accion | "ninguna")[]) => lista.filter((x): x is Accion => x !== "ninguna");
  return {
    turno: f.turno,
    yo: {
      arma: f.mi_arma,
      armadura: f.mi_armadura,
      stats: { fuerza: f.mi_fuerza, velocidad: f.mi_velocidad, defensa: f.mi_defensa },
      vidaPct: f.mi_vida_pct,
      esLeon: false,
      ultimas: acciones(f.mi_ult_1, f.mi_ult_2),
    },
    rival: {
      arma: f.rival_arma === "ninguna" ? null : f.rival_arma,
      armadura: f.rival_armadura === "ninguna" ? null : f.rival_armadura,
      stats: { fuerza: f.rival_fuerza, velocidad: f.rival_velocidad, defensa: f.rival_defensa },
      vidaPct: f.rival_vida_pct,
      esLeon: f.rival_es_leon === 1,
      ultimas: acciones(f.rival_ult_1, f.rival_ult_2, f.rival_ult_3),
    },
  };
}

describe("jugarCombate", () => {
  it("no cambia el combate: el registro es el mismo que da el motor con las reglas del dataset", () => {
    const { registro } = jugarCombate(DUELO);
    expect(registro).toEqual(
      simularCombate(DUELO.a, DUELO.b, {
        semilla: DUELO.semilla,
        armas: REGLAS_DEL_DATASET.armas,
        maxTurnos: REGLAS_DEL_DATASET.maxTurnos,
      }),
    );
  });

  // El reequilibrio del 14/12/2026 no cambia el CSV: los escribas apuntaron combates antiguos.
  it("los gladiadores del dataset tienen las stats de antes del reequilibrio", () => {
    const hacha: Combate = { ...DUELO, a: { ...DUELO.a, arma: "hacha", armadura: "pesada", puntos: { fuerza: 0, velocidad: 0, defensa: 0 } } };
    const { filas } = jugarCombate(hacha);
    expect(filas[0]).toMatchObject({ mi_arma: "hacha", mi_fuerza: 16, mi_velocidad: 5, mi_defensa: 14 });
  });

  it("entre gladiadores hay dos filas por turno: primero la de A y después la de B", () => {
    const { registro, filas } = jugarCombate(DUELO);
    expect(filas).toHaveLength(2 * registro.turnos.length);
    registro.turnos.forEach((turno, i) => {
      const [deA, deB] = [filas[2 * i]!, filas[2 * i + 1]!];
      expect([deA.turno, deB.turno]).toEqual([turno.turno, turno.turno]);
      expect([deA.gladiador, deB.gladiador]).toEqual(["Gladiador a", "Gladiador b"]);
      expect([deA.mi_accion, deA.accion_rival]).toEqual([turno.a.accion, turno.b.accion]);
      expect([deB.mi_accion, deB.accion_rival]).toEqual([turno.b.accion, turno.a.accion]);
    });
    for (const f of filas) {
      expect([f.id_combate, f.arena, f.fecha]).toEqual([7, "Capua", "2025-03-14"]);
    }
  });

  it("contra el león solo hay una fila por turno, la del gladiador", () => {
    const { registro, filas } = jugarCombate(CONTRA_LEON);
    expect(filas).toHaveLength(registro.turnos.length);
    for (const f of filas) {
      expect(f.gladiador).toBe("Gladiador a");
      expect(f.rival_es_leon).toBe(1);
      expect([f.rival_arma, f.rival_armadura]).toEqual(["ninguna", "ninguna"]);
      expect([f.rival_fuerza, f.rival_velocidad, f.rival_defensa]).toEqual([
        LEON.stats.fuerza, LEON.stats.velocidad, LEON.stats.defensa,
      ]);
    }
  });

  it("el primer turno empieza con toda la vida y sin acciones anteriores", () => {
    const [primera] = jugarCombate(DUELO).filas as [FilaLimpia];
    expect([primera.turno, primera.mi_vida_pct, primera.rival_vida_pct]).toEqual([1, 100, 100]);
    expect([primera.rival_ult_1, primera.rival_ult_2, primera.rival_ult_3, primera.mi_ult_1, primera.mi_ult_2])
      .toEqual(["ninguna", "ninguna", "ninguna", "ninguna", "ninguna"]);
  });

  it("el resultado de cada fila es el del gladiador de esa fila", () => {
    for (let semilla = 1; semilla <= 20; semilla++) {
      const { registro, filas } = jugarCombate({ ...DUELO, semilla });
      const esperado = {
        a: { a: "victoria", b: "derrota", empate: "empate" }[registro.resultado],
        b: { a: "derrota", b: "victoria", empate: "empate" }[registro.resultado],
      };
      for (const f of filas) {
        expect(f.resultado_combate).toBe(f.gladiador === "Gladiador a" ? esperado.a : esperado.b);
      }
    }
  });

  it("el % de vida lleva como mucho un decimal (el león, sobre 300, daría decimales infinitos)", () => {
    const { filas } = jugarCombate(CONTRA_LEON);
    for (const f of filas) {
      expect(Math.round(f.rival_vida_pct * 10) / 10).toBe(f.rival_vida_pct);
      expect(Math.round(f.mi_vida_pct * 10) / 10).toBe(f.mi_vida_pct);
    }
  });

  it("con la fila del CSV, el modelo recibe lo mismo que recibirá en la arena", () => {
    for (const combate of [DUELO, CONTRA_LEON]) {
      const vistasA: VistaTurno[] = [];
      const vistasB: VistaTurno[] = [];
      const { filas } = jugarCombate({ ...combate, a: espiar(combate.a, vistasA), b: espiar(combate.b, vistasB) });

      const filasDeA = filas.filter((f) => f.gladiador === "Gladiador a");
      const filasDeB = filas.filter((f) => f.gladiador === "Gladiador b");
      const parejas = [
        ...filasDeA.map((f, i) => [f, vistasA[i]!] as const),
        ...filasDeB.map((f, i) => [f, vistasB[i]!] as const),
      ];
      expect(parejas.length).toBe(filas.length);

      for (const [fila, vista] of parejas) {
        const desdeCsv = construirEntradas(vistaDeFila(fila));
        const enArena = construirEntradas(vista);
        // Solo cambia el redondeo de la vida a un decimal: como mucho 0,05.
        desdeCsv.forEach((valor, i) => expect(valor).toBeCloseTo(enArena[i]!, 1));
      }
    }
  });
});
