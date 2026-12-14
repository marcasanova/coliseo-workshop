import { describe, expect, it } from "vitest";
import {
  cifrarCodigo,
  descifrarCodigo,
  esCodigoValido,
  generarCodigo,
  hashDeCodigo,
  normalizarCodigo,
} from "./codigo-equipo";

describe("código de equipo (docs/contratos.md §5)", () => {
  it("se genera con el formato PALABRA-NNNN en mayúsculas", () => {
    for (let i = 0; i < 200; i++) {
      expect(generarCodigo()).toMatch(/^[A-Z]{3,8}-\d{4}$/);
    }
  });

  it("no se repite con facilidad", () => {
    const codigos = new Set(Array.from({ length: 200 }, () => generarCodigo()));
    expect(codigos.size).toBeGreaterThan(195);
  });

  it("reconoce los códigos bien escritos", () => {
    expect(esCodigoValido("LOBO-7342")).toBe(true);
    expect(esCodigoValido("AGUILA-0001")).toBe(true);
    for (const malo of ["", "LOBO", "LOBO-734", "LOBO-73422", "lobo-7342", "LOBO 7342", "L0BO-7342", "LOBO-7342 "]) {
      expect(esCodigoValido(malo), malo).toBe(false);
    }
  });

  it("normaliza lo que teclea el alumno: espacios y minúsculas", () => {
    expect(normalizarCodigo("  lobo-7342 ")).toBe("LOBO-7342");
    expect(normalizarCodigo("Lobo-7342")).toBe("LOBO-7342");
    expect(esCodigoValido(normalizarCodigo(" lobo-7342\n"))).toBe(true);
  });

  it("el hash es estable, depende del secreto y no contiene el código", () => {
    const hash = hashDeCodigo("LOBO-7342", "secreto-1");
    expect(hash).toBe(hashDeCodigo("LOBO-7342", "secreto-1"));
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).not.toBe(hashDeCodigo("LOBO-7343", "secreto-1"));
    expect(hash).not.toBe(hashDeCodigo("LOBO-7342", "secreto-2"));
    expect(hash).not.toContain("7342");
  });

  it("no calcula el hash sin secreto", () => {
    expect(() => hashDeCodigo("LOBO-7342", "")).toThrow();
  });
});

describe("código cifrado, para que el admin lo pueda volver a ver", () => {
  it("se descifra con el mismo secreto", () => {
    const cifrado = cifrarCodigo("LOBO-7342", "secreto-1");
    expect(descifrarCodigo(cifrado, "secreto-1")).toBe("LOBO-7342");
  });

  it("no contiene el código y cambia cada vez", () => {
    const cifrado = cifrarCodigo("LOBO-7342", "secreto-1");
    expect(cifrado).not.toContain("LOBO");
    expect(cifrado).not.toContain("7342");
    expect(cifrado).not.toBe(cifrarCodigo("LOBO-7342", "secreto-1"));
  });

  it("con otro secreto no se puede leer", () => {
    expect(descifrarCodigo(cifrarCodigo("LOBO-7342", "secreto-1"), "secreto-2")).toBeNull();
  });

  it("un texto roto o vacío no se puede leer", () => {
    const cifrado = cifrarCodigo("LOBO-7342", "secreto-1");
    const cambiado = `${cifrado.slice(0, -2)}${cifrado.endsWith("AA") ? "BB" : "AA"}`;
    for (const malo of ["", "hola", "a.b.c", cambiado]) {
      expect(descifrarCodigo(malo, "secreto-1"), malo).toBeNull();
    }
  });

  it("no cifra sin secreto", () => {
    expect(() => cifrarCodigo("LOBO-7342", "")).toThrow();
  });
});
