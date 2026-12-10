import { describe, expect, it } from "vitest";
import { crearAzar } from "@coliseo/motor";
import { COLUMNAS_CSV, RANGOS, type Fila, type FilaLimpia } from "../src/columnas";
import { COLUMNAS_TEXTO_SUCIO, SUCIEDAD, embrutar } from "../src/embrutar";
import { filasDePrueba } from "./filas-de-prueba";

const LIMPIAS = filasDePrueba(600, 7);
const N_COMBATES = new Set(LIMPIAS.map((f) => f.id_combate)).size;
const { filas: SUCIAS, informe } = embrutar(LIMPIAS, crearAzar(42));

const clave = (f: Fila | FilaLimpia) => JSON.stringify(COLUMNAS_CSV.map((c) => f[c]));

/** Lo mismo que harán los alumnos en el notebook, en el mismo orden. */
function quitarDuplicados(filas: Fila[]): Fila[] {
  const vistas = new Set<string>();
  return filas.filter((f) => {
    const k = clave(f);
    if (vistas.has(k)) return false;
    vistas.add(k);
    return true;
  });
}
const normalizarTexto = (v: unknown) => (typeof v === "string" ? v.trim().toLowerCase() : v);

function proporcion(filas: Fila[], cumple: (f: Fila) => boolean): number {
  return filas.filter(cumple).length / filas.length;
}

describe("embrutar", () => {
  it("no modifica las filas limpias que recibe", () => {
    const limpias = filasDePrueba(20, 3);
    const copia = JSON.parse(JSON.stringify(limpias));
    embrutar(limpias, crearAzar(1));
    expect(limpias).toEqual(copia);
  });

  it("con la misma semilla da exactamente lo mismo", () => {
    const otra = embrutar(LIMPIAS, crearAzar(42)).filas;
    expect(otra).toEqual(SUCIAS);
    expect(embrutar(LIMPIAS, crearAzar(43)).filas).not.toEqual(SUCIAS);
  });

  describe("duplicados", () => {
    it("copia combates enteros, un ~4 % de ellos", () => {
      const esperados = Math.round(SUCIEDAD.duplicados.proporcionCombates * N_COMBATES);
      expect(informe.combatesDuplicados).toBe(esperados);
      expect(SUCIAS.length).toBe(LIMPIAS.length + informe.filasDuplicadas);
    });

    it("drop_duplicates() los quita todos y solo esos", () => {
      expect(quitarDuplicados(SUCIAS).length).toBe(LIMPIAS.length);
    });

    it("la trampa: el 85 % de los combates duplicados son combates ganados con hacha", () => {
      expect(informe.combatesDuplicadosConHacha).toBe(
        Math.round(informe.combatesDuplicados * SUCIEDAD.duplicados.sesgoHacha),
      );
      // Lo comprobamos también mirando las filas: qué combates tienen más filas que antes
      // y cuántos de ellos los ganó un gladiador con hacha.
      const filasPorCombate = (filas: (Fila | FilaLimpia)[]) => {
        const cuenta = new Map<unknown, number>();
        for (const f of filas) cuenta.set(f.id_combate, (cuenta.get(f.id_combate) ?? 0) + 1);
        return cuenta;
      };
      const antes = filasPorCombate(LIMPIAS);
      const despues = filasPorCombate(SUCIAS);
      const repetidos = [...antes.keys()].filter((id) => despues.get(id)! > antes.get(id)!);
      const ganadoConHacha = (id: unknown) =>
        LIMPIAS.some((f) => f.id_combate === id && f.mi_arma === "hacha" && f.resultado_combate === "victoria");

      expect(repetidos.length).toBe(informe.combatesDuplicados);
      expect(repetidos.filter(ganadoConHacha).length).toBe(informe.combatesDuplicadosConHacha);
    });

    it("la trampa: con duplicados, la hacha gana más que antes, y más que ninguna otra arma", () => {
      const victorias = (filas: (Fila | FilaLimpia)[], arma: string) => {
        const deArma = filas.filter((f) => normalizarTexto(f.mi_arma) === arma);
        return deArma.filter((f) => f.resultado_combate === "victoria").length / deArma.length;
      };
      const subida = (arma: string) => victorias(SUCIAS, arma) - victorias(LIMPIAS, arma);
      expect(subida("hacha")).toBeGreaterThan(0.01);
      for (const arma of ["espada", "lanza", "tridente"]) expect(subida("hacha")).toBeGreaterThan(subida(arma));
    });
  });

  describe("texto desigual", () => {
    it("ensucia ~15 % de las armas y armaduras", () => {
      for (const col of COLUMNAS_TEXTO_SUCIO) {
        const p = proporcion(SUCIAS, (f) => typeof f[col] === "string" && f[col] !== normalizarTexto(f[col]));
        expect(p, col).toBeGreaterThan(SUCIEDAD.texto.proporcion - 0.02);
        expect(p, col).toBeLessThan(SUCIEDAD.texto.proporcion + 0.02);
      }
    });

    it("solo usa mayúsculas y espacios: strip() + lower() lo arregla todo", () => {
      // Se apuntan los problemas y se comprueba una vez al final: un expect por celda es muy lento.
      const problemas: string[] = [];
      quitarDuplicados(SUCIAS).forEach((f, i) => {
        for (const col of COLUMNAS_TEXTO_SUCIO) {
          if (f[col] !== null && normalizarTexto(f[col]) !== LIMPIAS[i]![col]) {
            problemas.push(`fila ${i}: ${col} = «${f[col]}»`);
          }
        }
      });
      expect(problemas.length, problemas.slice(0, 10).join("\n")).toBe(0);
    });

    it("también funciona en el orden del notebook: primero el texto y después los duplicados", () => {
      const textoArreglado = SUCIAS.map((f) => {
        const copia = { ...f };
        for (const col of COLUMNAS_TEXTO_SUCIO) copia[col] = normalizarTexto(copia[col]) as Fila[typeof col];
        return copia;
      });
      expect(quitarDuplicados(textoArreglado).length).toBe(LIMPIAS.length);
    });

    it("no toca el resto de columnas de texto", () => {
      const sinDup = quitarDuplicados(SUCIAS);
      const intactas = COLUMNAS_CSV.filter(
        (c) => typeof LIMPIAS[0]![c] === "string" && !COLUMNAS_TEXTO_SUCIO.includes(c) && c !== "accion_rival",
      );
      const problemas: string[] = [];
      sinDup.forEach((f, i) => {
        for (const col of intactas) {
          if (f[col] !== LIMPIAS[i]![col]) problemas.push(`fila ${i}: ${col} = «${f[col]}»`);
        }
      });
      expect(intactas.length).toBeGreaterThan(5);
      expect(problemas.length, problemas.slice(0, 10).join("\n")).toBe(0);
    });
  });

  describe("vacíos", () => {
    it("deja ~3 % de vacíos en las vidas y la velocidad del rival, y ~1 % en accion_rival", () => {
      for (const [col, p] of Object.entries(SUCIEDAD.vacios)) {
        const real = proporcion(SUCIAS, (f) => f[col as keyof Fila] === null);
        expect(real, col).toBeGreaterThan(p * 0.6);
        expect(real, col).toBeLessThan(p * 1.4);
      }
    });

    it("no deja vacíos en ninguna otra columna", () => {
      const conVacios = COLUMNAS_CSV.filter((c) => SUCIAS.some((f) => f[c] === null));
      expect(conVacios.sort()).toEqual(Object.keys(SUCIEDAD.vacios).sort());
    });
  });

  describe("valores imposibles", () => {
    const fueraDeRango = (f: Fila) =>
      Object.entries(RANGOS).filter(([col, [min, max]]) => {
        const v = f[col as keyof Fila];
        return typeof v === "number" && (v < min || v > max);
      });

    it("~0,5 % de las filas tienen un valor imposible, solo en la vida o la fuerza", () => {
      const p = proporcion(SUCIAS, (f) => fueraDeRango(f).length > 0);
      expect(p).toBeGreaterThan(SUCIEDAD.imposibles.proporcion * 0.5);
      expect(p).toBeLessThan(SUCIEDAD.imposibles.proporcion * 1.5);
      const columnas = new Set(SUCIAS.flatMap((f) => fueraDeRango(f).map(([c]) => c)));
      expect([...columnas].sort()).toEqual(["mi_fuerza", "mi_vida_pct"]);
    });

    it("los valores imposibles son obvios: 250, -10 o 999", () => {
      const valores = new Set(SUCIAS.flatMap((f) => fueraDeRango(f).map(([c]) => f[c as keyof Fila])));
      for (const v of valores) expect([250, -10, 999]).toContain(v);
    });
  });

  it("el informe cuadra con lo que hay en las filas", () => {
    expect(informe.vacios.accion_rival).toBe(SUCIAS.filter((f) => f.accion_rival === null).length);
    expect(informe.imposibles).toBe(
      SUCIAS.filter((f) => Object.entries(RANGOS).some(([c, [min, max]]) => {
        const v = f[c as keyof Fila];
        return typeof v === "number" && (v < min || v > max);
      })).length,
    );
  });
});
