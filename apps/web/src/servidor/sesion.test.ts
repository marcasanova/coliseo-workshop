import { describe, expect, it } from "vitest";
import {
  cookieDeCierre,
  cookieDeSesion,
  DURACION_SESION_MS,
  firmarSesion,
  leerSesion,
  NOMBRE_COOKIE,
  sesionDePeticion,
} from "./sesion";

const SECRETO = "un-secreto-de-prueba-bastante-largo";
const AHORA = 1_800_000_000_000;

describe("sesión en cookie firmada (docs/web.md §4)", () => {
  it("una sesión firmada se vuelve a leer igual", () => {
    const deEquipo = firmarSesion({ tipo: "equipo", equipoId: "abc-123" }, SECRETO, AHORA);
    expect(leerSesion(deEquipo, SECRETO, AHORA)).toEqual({ tipo: "equipo", equipoId: "abc-123" });
    const deAdmin = firmarSesion({ tipo: "admin" }, SECRETO, AHORA);
    expect(leerSesion(deAdmin, SECRETO, AHORA)).toEqual({ tipo: "admin" });
  });

  it("rechaza una cookie manipulada", () => {
    const cookie = firmarSesion({ tipo: "equipo", equipoId: "abc-123" }, SECRETO, AHORA);
    const [datos = "", firma = ""] = cookie.split(".");

    // Cambiar el equipo conservando la firma.
    const otros = Buffer.from(
      JSON.stringify({ tipo: "equipo", equipoId: "otro-equipo", caduca: AHORA + 1000 }),
    ).toString("base64url");
    expect(leerSesion(`${otros}.${firma}`, SECRETO, AHORA)).toBeNull();

    // Hacerse admin conservando la firma.
    const admin = Buffer.from(JSON.stringify({ tipo: "admin", caduca: AHORA + 1000 })).toString("base64url");
    expect(leerSesion(`${admin}.${firma}`, SECRETO, AHORA)).toBeNull();

    // Tocar la firma.
    const firmaMala = (firma.startsWith("A") ? "B" : "A") + firma.slice(1);
    expect(leerSesion(`${datos}.${firmaMala}`, SECRETO, AHORA)).toBeNull();
  });

  it("rechaza una cookie firmada con otro secreto", () => {
    const cookie = firmarSesion({ tipo: "admin" }, "otro-secreto", AHORA);
    expect(leerSesion(cookie, SECRETO, AHORA)).toBeNull();
  });

  it("caduca", () => {
    const cookie = firmarSesion({ tipo: "admin" }, SECRETO, AHORA);
    expect(leerSesion(cookie, SECRETO, AHORA + DURACION_SESION_MS - 1)).toEqual({ tipo: "admin" });
    expect(leerSesion(cookie, SECRETO, AHORA + DURACION_SESION_MS + 1)).toBeNull();
  });

  it("rechaza basura sin lanzar errores", () => {
    for (const valor of ["", "hola", "a.b", "a.b.c", "....", "e30.e30", undefined, null]) {
      expect(leerSesion(valor, SECRETO, AHORA)).toBeNull();
    }
  });

  it("no firma ni lee sin secreto", () => {
    expect(() => firmarSesion({ tipo: "admin" }, "", AHORA)).toThrow();
    expect(() => leerSesion("a.b", "", AHORA)).toThrow();
  });

  describe("cabeceras", () => {
    it("la cookie es httpOnly, sameSite=lax y para toda la web", () => {
      const cabecera = cookieDeSesion("valor", { segura: false });
      expect(cabecera).toContain(`${NOMBRE_COOKIE}=valor`);
      expect(cabecera).toContain("HttpOnly");
      expect(cabecera).toContain("SameSite=Lax");
      expect(cabecera).toContain("Path=/");
      expect(cabecera).toContain(`Max-Age=${DURACION_SESION_MS / 1000}`);
      expect(cabecera).not.toContain("Secure");
    });

    it("en producción lleva Secure", () => {
      expect(cookieDeSesion("valor", { segura: true })).toContain("Secure");
    });

    it("al salir se borra", () => {
      const cabecera = cookieDeCierre({ segura: false });
      expect(cabecera).toContain(`${NOMBRE_COOKIE}=;`);
      expect(cabecera).toContain("Max-Age=0");
    });

    it("lee la sesión de la cabecera Cookie de una petición", () => {
      const valor = firmarSesion({ tipo: "equipo", equipoId: "abc" }, SECRETO, AHORA);
      const peticion = new Request("http://localhost/api/equipo", {
        headers: { cookie: `otra=1; ${NOMBRE_COOKIE}=${valor}; tema=oscuro` },
      });
      expect(sesionDePeticion(peticion, SECRETO, AHORA)).toEqual({ tipo: "equipo", equipoId: "abc" });
      expect(sesionDePeticion(new Request("http://localhost/"), SECRETO, AHORA)).toBeNull();
    });
  });
});
