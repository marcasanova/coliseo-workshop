// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { apuntarCodigo, codigosApuntados, olvidarCodigos, quedarseCon } from "./codigos-de-admin";

beforeEach(() => {
  window.localStorage.clear();
});

describe("códigos apuntados en el navegador del admin", () => {
  it("al principio no hay ninguno", () => {
    expect(codigosApuntados()).toEqual({});
  });

  it("apunta el código de cada equipo y los devuelve por equipo", () => {
    apuntarCodigo("e1", "LOBO-1234");
    apuntarCodigo("e2", "HIENA-5678");
    expect(codigosApuntados()).toEqual({ e1: "LOBO-1234", e2: "HIENA-5678" });
  });

  it("un código nuevo sustituye al anterior", () => {
    apuntarCodigo("e1", "LOBO-1234");
    apuntarCodigo("e1", "LOBO-9999");
    expect(codigosApuntados()).toEqual({ e1: "LOBO-9999" });
  });

  it("se queda solo con los equipos que siguen existiendo", () => {
    apuntarCodigo("e1", "LOBO-1234");
    apuntarCodigo("e2", "HIENA-5678");
    quedarseCon(["e2", "e3"]);
    expect(codigosApuntados()).toEqual({ e2: "HIENA-5678" });
  });

  it("los olvida todos", () => {
    apuntarCodigo("e1", "LOBO-1234");
    olvidarCodigos();
    expect(codigosApuntados()).toEqual({});
  });

  it("si lo guardado está estropeado, es como si no hubiera nada", () => {
    for (const roto of ["{no es json", "[1,2]", '"texto"', "null", '{"e1": 5}']) {
      window.localStorage.setItem("coliseo_codigos_de_equipo", roto);
      expect(codigosApuntados(), roto).toEqual({});
    }
  });
});
