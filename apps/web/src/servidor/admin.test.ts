import { describe, expect, it } from "vitest";
import { hashDeContrasena, verificarContrasena } from "./admin";

describe("contraseña de admin (docs/web.md §4)", () => {
  const hash = hashDeContrasena("gladiador-2026");

  it("la contraseña correcta entra", () => {
    expect(verificarContrasena("gladiador-2026", hash)).toBe(true);
  });

  it("una contraseña distinta no entra", () => {
    for (const mala of ["gladiador-2027", "Gladiador-2026", "gladiador-2026 ", ""]) {
      expect(verificarContrasena(mala, hash), mala).toBe(false);
    }
  });

  it("el hash no contiene la contraseña y cambia cada vez (sal aleatoria)", () => {
    expect(hash).not.toContain("gladiador");
    expect(hash).toMatch(/^scrypt:[0-9a-f]{32}:[0-9a-f]{128}$/);
    expect(hashDeContrasena("gladiador-2026")).not.toBe(hash);
  });

  it("el hash se puede pegar tal cual en un archivo .env: no lleva $ ni comillas ni espacios", () => {
    // Next.js expande los $ de los .env: un hash con $ se quedaría a medias sin avisar.
    expect(hash).toMatch(/^[a-z0-9:]+$/);
  });

  it("sin hash configurado, o con uno mal formado, no entra nadie", () => {
    for (const malo of [undefined, "", "gladiador-2026", "scrypt:zz:zz", "md5:aa:bb", hash.replaceAll(":", "$")]) {
      expect(verificarContrasena("gladiador-2026", malo)).toBe(false);
    }
  });

  it("no acepta contraseñas vacías al crear el hash", () => {
    expect(() => hashDeContrasena("")).toThrow();
  });
});
