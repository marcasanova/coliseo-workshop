import { describe, expect, it } from "vitest";
import { PUNTOS_LIBRES, validarEquipamiento } from "../src/index";

const buena = {
  arma: "hacha",
  armadura: "ligera",
  puntos: { fuerza: 2, velocidad: 3, defensa: 0 },
};

describe("validarEquipamiento", () => {
  it("acepta arma, armadura y los 5 puntos repartidos", () => {
    expect(PUNTOS_LIBRES).toBe(5);
    expect(validarEquipamiento(buena)).toEqual({ ok: true, equipamiento: buena });
  });

  it("devuelve solo los campos del equipamiento, sin lo que sobre", () => {
    const resultado = validarEquipamiento({
      ...buena,
      vida: 9999,
      puntos: { ...buena.puntos, suerte: 10 },
    });
    expect(resultado).toEqual({ ok: true, equipamiento: buena });
  });

  it("acepta todos los puntos en un solo stat", () => {
    const puntos = { fuerza: 0, velocidad: 0, defensa: 5 };
    expect(validarEquipamiento({ ...buena, puntos }).ok).toBe(true);
  });

  it("rechaza un arma que no existe", () => {
    for (const arma of ["espadón", "", null, undefined, 3, "Hacha"]) {
      expect(validarEquipamiento({ ...buena, arma })).toEqual({
        ok: false,
        mensaje: "❌ Elige un arma: espada, lanza, hacha o tridente.",
      });
    }
  });

  it("rechaza una armadura que no existe", () => {
    for (const armadura of ["de oro", "", null, undefined]) {
      expect(validarEquipamiento({ ...buena, armadura })).toEqual({
        ok: false,
        mensaje: "❌ Elige una armadura: ligera, media o pesada.",
      });
    }
  });

  it("rechaza puntos que no son enteros de 0 en adelante", () => {
    const malos = [
      { fuerza: -1, velocidad: 3, defensa: 3 },
      { fuerza: 1.5, velocidad: 1.5, defensa: 2 },
      { fuerza: "2", velocidad: 3, defensa: 0 },
      { fuerza: 2, velocidad: 3 },
      { fuerza: Number.NaN, velocidad: 3, defensa: 2 },
      { fuerza: Number.POSITIVE_INFINITY, velocidad: 0, defensa: 0 },
      null,
      undefined,
      [2, 3, 0],
      "2,3,0",
    ];
    for (const puntos of malos) {
      expect(validarEquipamiento({ ...buena, puntos }), JSON.stringify(puntos)).toEqual({
        ok: false,
        mensaje: "❌ Los puntos de Fuerza, Velocidad y Defensa tienen que ser números enteros, de 0 en adelante.",
      });
    }
  });

  it("rechaza repartir más o menos puntos de los que hay", () => {
    expect(validarEquipamiento({ ...buena, puntos: { fuerza: 3, velocidad: 3, defensa: 1 } })).toEqual({
      ok: false,
      mensaje: "❌ Tienes que repartir exactamente 5 puntos (has repartido 7).",
    });
    expect(validarEquipamiento({ ...buena, puntos: { fuerza: 0, velocidad: 0, defensa: 0 } })).toEqual({
      ok: false,
      mensaje: "❌ Tienes que repartir exactamente 5 puntos (has repartido 0).",
    });
  });

  it("con puntos extra de haber pasado de ronda, el total cambia", () => {
    const puntos = { fuerza: 4, velocidad: 3, defensa: 1 };
    expect(validarEquipamiento({ ...buena, puntos }, 8).ok).toBe(true);
    expect(validarEquipamiento(buena, 8)).toEqual({
      ok: false,
      mensaje: "❌ Tienes que repartir exactamente 8 puntos (has repartido 5).",
    });
  });

  it("rechaza lo que no es un objeto", () => {
    for (const entrada of [null, undefined, "hacha", 5, []]) {
      expect(validarEquipamiento(entrada).ok).toBe(false);
    }
  });
});
