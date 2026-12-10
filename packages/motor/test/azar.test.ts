import { describe, expect, it } from "vitest";
import { crearAzar } from "../src/azar";

describe("azar con semilla", () => {
  it("la misma semilla da la misma secuencia", () => {
    const a = crearAzar(42);
    const b = crearAzar(42);
    const secuenciaA = Array.from({ length: 20 }, () => a.siguiente());
    const secuenciaB = Array.from({ length: 20 }, () => b.siguiente());
    expect(secuenciaA).toEqual(secuenciaB);
  });

  it("semillas distintas dan secuencias distintas", () => {
    const a = crearAzar(1);
    const b = crearAzar(2);
    expect(a.siguiente()).not.toBe(b.siguiente());
  });

  it("la secuencia de una semilla no cambia entre versiones", () => {
    // Valores fijados: si cambian, cambian todos los combates y el dataset.
    const azar = crearAzar(2026);
    const primeros = [azar.siguiente(), azar.siguiente(), azar.siguiente()];
    expect(primeros).toMatchInlineSnapshot(`
      [
        0.45540769933722913,
        0.30849614599719644,
        0.6611574492417276,
      ]
    `);
  });

  it("siguiente() devuelve valores en [0, 1)", () => {
    const azar = crearAzar(7);
    for (let i = 0; i < 5000; i++) {
      const valor = azar.siguiente();
      expect(valor).toBeGreaterThanOrEqual(0);
      expect(valor).toBeLessThan(1);
    }
  });

  it("entre(min, max) devuelve valores dentro del rango", () => {
    const azar = crearAzar(7);
    for (let i = 0; i < 5000; i++) {
      const valor = azar.entre(0.85, 1.15);
      expect(valor).toBeGreaterThanOrEqual(0.85);
      expect(valor).toBeLessThan(1.15);
    }
  });

  it("entre() cubre todo el rango de forma uniforme", () => {
    const azar = crearAzar(99);
    const valores = Array.from({ length: 20000 }, () => azar.entre(0, 1));
    const media = valores.reduce((suma, v) => suma + v, 0) / valores.length;
    expect(media).toBeGreaterThan(0.48);
    expect(media).toBeLessThan(0.52);
    expect(Math.min(...valores)).toBeLessThan(0.01);
    expect(Math.max(...valores)).toBeGreaterThan(0.99);
  });

  it("elegir() devuelve un elemento de la lista y los usa todos", () => {
    const azar = crearAzar(5);
    const lista = ["a", "b", "c"] as const;
    const vistos = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const elegido = azar.elegir(lista);
      expect(lista).toContain(elegido);
      vistos.add(elegido);
    }
    expect(vistos.size).toBe(3);
  });

  it("ocurre(p) acierta aproximadamente una fracción p de las veces", () => {
    const azar = crearAzar(11);
    let aciertos = 0;
    for (let i = 0; i < 20000; i++) {
      if (azar.ocurre(0.25)) aciertos++;
    }
    expect(aciertos / 20000).toBeGreaterThan(0.23);
    expect(aciertos / 20000).toBeLessThan(0.27);
  });

  it("acepta cualquier entero como semilla", () => {
    expect(() => crearAzar(-5).siguiente()).not.toThrow();
    expect(() => crearAzar(2 ** 40).siguiente()).not.toThrow();
    expect(crearAzar(0).siguiente()).toBeLessThan(1);
  });
});
