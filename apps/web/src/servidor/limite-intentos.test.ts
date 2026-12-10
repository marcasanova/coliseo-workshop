import { describe, expect, it } from "vitest";
import { crearLimiteDeIntentos } from "./limite-intentos";

const MINUTO = 60_000;

describe("límite de intentos fallidos (docs/web.md §4)", () => {
  const nuevo = () => crearLimiteDeIntentos({ maximo: 3, ventanaMs: 5 * MINUTO });

  it("no bloquea hasta superar el máximo de fallos", () => {
    const limite = nuevo();
    expect(limite.bloqueado("1.1.1.1", 0)).toBe(false);
    limite.apuntarFallo("1.1.1.1", 0);
    limite.apuntarFallo("1.1.1.1", 1000);
    limite.apuntarFallo("1.1.1.1", 2000);
    expect(limite.bloqueado("1.1.1.1", 3000)).toBe(false);
    limite.apuntarFallo("1.1.1.1", 3000);
    expect(limite.bloqueado("1.1.1.1", 4000)).toBe(true);
  });

  it("cada dirección va por separado", () => {
    const limite = nuevo();
    for (let i = 0; i < 10; i++) limite.apuntarFallo("1.1.1.1", i);
    expect(limite.bloqueado("1.1.1.1", 100)).toBe(true);
    expect(limite.bloqueado("2.2.2.2", 100)).toBe(false);
  });

  it("los fallos caducan al pasar la ventana", () => {
    const limite = nuevo();
    for (let i = 0; i < 10; i++) limite.apuntarFallo("1.1.1.1", i);
    expect(limite.bloqueado("1.1.1.1", 5 * MINUTO - 1)).toBe(true);
    expect(limite.bloqueado("1.1.1.1", 5 * MINUTO + 100)).toBe(false);
  });

  it("solo cuentan los fallos: muchas peticiones correctas no bloquean", () => {
    // Toda la clase comparte la IP pública de la universidad.
    const limite = nuevo();
    for (let i = 0; i < 1000; i++) expect(limite.bloqueado("1.1.1.1", i)).toBe(false);
  });

  it("no guarda direcciones para siempre", () => {
    const limite = nuevo();
    for (let i = 0; i < 500; i++) limite.apuntarFallo(`10.0.0.${i}`, 0);
    limite.apuntarFallo("9.9.9.9", 6 * MINUTO);
    expect(limite.direccionesVigiladas()).toBe(1);
  });
});
