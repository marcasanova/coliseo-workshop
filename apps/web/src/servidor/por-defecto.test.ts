import {
  crearAzar,
  decisorDeModelo,
  PUNTOS_LIBRES,
  simularCombate,
  validarEquipamiento,
  validarModelo,
  type Accion,
  type Gladiador,
  type VistaTurno,
} from "@coliseo/motor";
import { describe, expect, it } from "vitest";
import { FORJA_POR_DEFECTO, modeloPorDefecto, NOMBRE_MODELO_POR_DEFECTO } from "./por-defecto";

const lado = {
  arma: "espada" as const,
  armadura: "media" as const,
  stats: { fuerza: 12, velocidad: 13, defensa: 9 },
  vidaPct: 100,
  esLeon: false,
  ultimas: [] as Accion[],
};

describe("modelo por defecto (para el equipo que no ha enviado ninguno)", () => {
  it("es un modelo válido para la arena", () => {
    expect(validarModelo(modeloPorDefecto())).toMatchObject({ ok: true });
    expect(modeloPorDefecto().nombre).toBe(NOMBRE_MODELO_POR_DEFECTO);
  });

  it("siempre ataca, vea lo que vea", () => {
    const decisor = decisorDeModelo(modeloPorDefecto());
    const vistas: VistaTurno[] = [
      { turno: 1, yo: lado, rival: lado },
      { turno: 9, yo: { ...lado, vidaPct: 10 }, rival: { ...lado, ultimas: ["fuerte", "defender"] } },
      { turno: 30, yo: lado, rival: { ...lado, arma: null, armadura: null, esLeon: true } },
    ];
    for (const vista of vistas) {
      expect(decisor(vista, crearAzar(1))).toEqual({ atacar: 1, fuerte: 0, defender: 0 });
    }
  });

  it("puede jugar un combate entero", () => {
    const gladiador = (id: string): Gladiador => ({
      id,
      nombre: id,
      arma: FORJA_POR_DEFECTO.arma,
      armadura: FORJA_POR_DEFECTO.armadura,
      puntos: FORJA_POR_DEFECTO.puntos,
      decisor: decisorDeModelo(modeloPorDefecto()),
    });
    const registro = simularCombate(gladiador("a"), gladiador("b"), { semilla: 7 });
    expect(registro.turnos.length).toBeGreaterThan(0);
    expect(registro.turnos.every((turno) => turno.a.accion === "atacar")).toBe(true);
  });
});

describe("forja por defecto (para el equipo que no ha forjado)", () => {
  it("es un equipamiento válido, con todos los puntos repartidos", () => {
    expect(validarEquipamiento(FORJA_POR_DEFECTO)).toMatchObject({ ok: true });
    const { fuerza, velocidad, defensa } = FORJA_POR_DEFECTO.puntos;
    expect(fuerza + velocidad + defensa).toBe(PUNTOS_LIBRES);
  });

  it("lleva dos colores en el formato de la forja", () => {
    expect(FORJA_POR_DEFECTO.color1).toMatch(/^#[0-9a-f]{6}$/);
    expect(FORJA_POR_DEFECTO.color2).toMatch(/^#[0-9a-f]{6}$/);
  });
});
