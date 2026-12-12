/**
 * Paridad con scikit-learn (docs/calidad.md §2): para los modelos exportados desde Python,
 * `predecir()` tiene que dar las mismas probabilidades que `predict_proba`.
 *
 * Los fixtures de `test/fixtures/paridad-*.json` los genera `notebook/generar_paridad.py` con el
 * código de ayuda del notebook y los datos limpios del taller. Si cambia el exportador o el CSV,
 * se vuelven a generar: `cd notebook && uv run python generar_paridad.py`.
 */
import { describe, expect, it } from "vitest";
import { entradasDeFila, predecir, validarModelo } from "../src/index";
import arbol from "./fixtures/paridad-arbol.json";
import boosting from "./fixtures/paridad-boosting.json";
import bosque from "./fixtures/paridad-bosque.json";
import entradas from "./fixtures/paridad-entradas.json";

const TOLERANCIA = 1e-9;

const FIXTURES = [
  { algoritmo: "arbol", fixture: arbol },
  { algoritmo: "bosque", fixture: bosque },
  { algoritmo: "boosting", fixture: boosting },
];

describe("paridad con scikit-learn", () => {
  it.each(FIXTURES)("$algoritmo: el modelo exportado es válido", ({ algoritmo, fixture }) => {
    const resultado = validarModelo(fixture.modelo);
    expect(resultado).toMatchObject({ ok: true });
    expect(fixture.modelo.algoritmo).toBe(algoritmo);
  });

  it.each(FIXTURES)("$algoritmo: mismas probabilidades que predict_proba", ({ fixture }) => {
    const resultado = validarModelo(fixture.modelo);
    if (!resultado.ok) throw new Error(resultado.mensaje);

    expect(fixture.entradas).toHaveLength(50);
    expect(fixture.probabilidades).toHaveLength(50);
    let distintas = 0;
    fixture.entradas.forEach((x, i) => {
      const obtenido = predecir(resultado.modelo, x);
      const esperado = fixture.probabilidades[i] ?? [];
      expect(Math.abs(obtenido.atacar - (esperado[0] ?? Number.NaN))).toBeLessThan(TOLERANCIA);
      expect(Math.abs(obtenido.fuerte - (esperado[1] ?? Number.NaN))).toBeLessThan(TOLERANCIA);
      expect(Math.abs(obtenido.defender - (esperado[2] ?? Number.NaN))).toBeLessThan(TOLERANCIA);
      if (i > 0 && JSON.stringify(esperado) !== JSON.stringify(fixture.probabilidades[0])) distintas++;
    });
    // Si todas las filas dieran lo mismo, el test no estaría comprobando el recorrido del árbol.
    expect(distintas).toBeGreaterThan(5);
  });

});

describe("paridad de las entradas con el notebook", () => {
  it("entradasDeFila da el mismo vector que preparar_entradas para las mismas filas del CSV", () => {
    expect(entradas.filas).toHaveLength(50);
    entradas.filas.forEach((fila, i) => {
      expect(entradasDeFila(fila)).toEqual(entradas.entradas[i]);
    });
    // Que las filas cubran los casos raros: el león y el primer turno («ninguna»)
    expect(entradas.filas.some((fila) => fila.rival_es_leon === "1")).toBe(true);
    expect(entradas.filas.some((fila) => fila.turno === "1")).toBe(true);
  });
});
