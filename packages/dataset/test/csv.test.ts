import { describe, expect, it } from "vitest";
import { COLUMNAS_CSV, type Fila } from "../src/columnas";
import { aCsv } from "../src/csv";
import { filasDePrueba } from "./filas-de-prueba";

describe("aCsv", () => {
  const [fila] = filasDePrueba(1, 1) as [Fila];

  it("la primera línea es la cabecera del contrato y acaba en salto de línea", () => {
    const texto = aCsv([fila]);
    const lineas = texto.split("\n");
    expect(lineas[0]).toBe(COLUMNAS_CSV.join(","));
    expect(texto.endsWith("\n")).toBe(true);
    expect(lineas).toHaveLength(3); // cabecera, fila y la línea vacía del final
  });

  it("escribe los valores en el orden de las columnas", () => {
    const linea = aCsv([fila]).split("\n")[1]!;
    expect(linea.split(",")).toEqual(COLUMNAS_CSV.map((c) => String(fila[c])));
  });

  it("los vacíos quedan como campo vacío y los decimales con punto", () => {
    const linea = aCsv([{ ...fila, mi_vida_pct: null, rival_vida_pct: 37.5 }]).split("\n")[1]!;
    const campos = linea.split(",");
    expect(campos[COLUMNAS_CSV.indexOf("mi_vida_pct")]).toBe("");
    expect(campos[COLUMNAS_CSV.indexOf("rival_vida_pct")]).toBe("37.5");
  });

  it("respeta los espacios del texto sucio", () => {
    const linea = aCsv([{ ...fila, mi_arma: " HACHA " }]).split("\n")[1]!;
    expect(linea.split(",")[COLUMNAS_CSV.indexOf("mi_arma")]).toBe(" HACHA ");
  });

  it("entrecomilla los textos con comas o comillas", () => {
    const linea = aCsv([{ ...fila, gladiador: 'Máximo, "el bravo"' }]).split("\n")[1]!;
    expect(linea).toContain('"Máximo, ""el bravo"""');
  });
});
