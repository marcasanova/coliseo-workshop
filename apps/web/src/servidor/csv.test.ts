import { describe, expect, it } from "vitest";
import { leerCsv } from "./csv";

describe("leerCsv", () => {
  it("convierte cada línea en un objeto con los nombres de la cabecera", () => {
    expect(leerCsv("turno,mi_arma,mi_vida_pct\n1,hacha,100\n2,lanza,87.5\n")).toEqual([
      { turno: "1", mi_arma: "hacha", mi_vida_pct: "100" },
      { turno: "2", mi_arma: "lanza", mi_vida_pct: "87.5" },
    ]);
  });

  it("admite finales de línea de Windows, sin salto final y líneas vacías", () => {
    expect(leerCsv("a,b\r\n1,2\r\n\r\n3,4")).toEqual([
      { a: "1", b: "2" },
      { a: "3", b: "4" },
    ]);
  });

  it("admite la marca BOM al principio del archivo", () => {
    expect(leerCsv("\uFEFFa,b\n1,2")).toEqual([{ a: "1", b: "2" }]);
  });

  it("entiende comillas, comas dentro de comillas y comillas dobles", () => {
    expect(leerCsv('gladiador,grito\n"Flamma, el Sirio","¡Por ""Roma""!"\n')).toEqual([
      { gladiador: "Flamma, el Sirio", grito: '¡Por "Roma"!' },
    ]);
  });

  it("deja vacíos los valores que faltan", () => {
    expect(leerCsv("a,b,c\n1,,3\n4")).toEqual([
      { a: "1", b: "", c: "3" },
      { a: "4", b: "", c: "" },
    ]);
  });

  it("un archivo vacío o solo con cabecera no tiene filas", () => {
    expect(leerCsv("")).toEqual([]);
    expect(leerCsv("a,b\n")).toEqual([]);
  });
});
