import { beforeAll, describe, expect, it } from "vitest";
import { GET as verEquipo } from "@/app/api/equipo/route";
import { DELETE as salir, POST as entrar } from "@/app/api/sesion/route";
import { firmarSesion, NOMBRE_COOKIE } from "@/servidor/sesion";
import {
  clienteSecreto,
  crearEquipoDePrueba,
  ipNueva,
  ponerFase,
  vaciarBaseDeDatos,
} from "./ayudas";

const SECRETO = process.env.SESSION_SECRET ?? "";

function peticion(
  ruta: string,
  opciones: { metodo?: string; cuerpo?: unknown; texto?: string; cookie?: string; ip?: string } = {},
): Request {
  const { metodo = "GET", cuerpo, texto, cookie, ip = ipNueva() } = opciones;
  const cabeceras: Record<string, string> = { "x-forwarded-for": ip };
  if (cookie) cabeceras.cookie = cookie;
  const body = texto ?? (cuerpo === undefined ? undefined : JSON.stringify(cuerpo));
  if (body !== undefined) cabeceras["Content-Type"] = "application/json";
  return new Request(`http://localhost:3100${ruta}`, { method: metodo, headers: cabeceras, body });
}

/** De la cabecera `Set-Cookie` de una respuesta, lo que el navegador devolvería en `Cookie`. */
function cookieDe(respuesta: Response): string {
  return (respuesta.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
}

describe("sesión de equipo", () => {
  let lobos: Awaited<ReturnType<typeof crearEquipoDePrueba>>;

  beforeAll(async () => {
    await vaciarBaseDeDatos();
    lobos = await crearEquipoDePrueba("Lobos");
    await ponerFase("entrenamiento");
  });

  const entrarCon = (codigo: unknown) =>
    entrar(peticion("/api/sesion", { metodo: "POST", cuerpo: { codigo } }));

  describe("POST /api/sesion", () => {
    it("200: con el código del equipo, abre la sesión con una cookie firmada", async () => {
      const respuesta = await entrarCon(lobos.codigo);
      expect(respuesta.status).toBe(200);
      expect(await respuesta.json()).toEqual({
        equipo: "Lobos",
        mensaje: "✅ Hola, equipo Lobos.",
      });

      const cookie = respuesta.headers.get("set-cookie") ?? "";
      expect(cookie).toMatch(new RegExp(`^${NOMBRE_COOKIE}=[^;]+;`));
      expect(cookie).toContain("HttpOnly");
      expect(cookie).toContain("SameSite=Lax");
      expect(cookie).toContain("Path=/");
      // Ni el código ni su hash viajan en la cookie.
      expect(cookie).not.toContain(lobos.codigo);
    });

    it("200: acepta el código en minúsculas y con espacios", async () => {
      const respuesta = await entrarCon(` ${lobos.codigo.toLowerCase()}  `);
      expect(respuesta.status).toBe(200);
    });

    it("401: código que no existe, sin abrir sesión", async () => {
      const respuesta = await entrarCon("LOBO-0000");
      expect(respuesta.status).toBe(401);
      expect(await respuesta.json()).toEqual({
        mensaje: "❌ Ese código de equipo no existe. Revísalo y vuelve a probar.",
      });
      expect(respuesta.headers.get("set-cookie")).toBeNull();
    });

    it("400: falta el código o el cuerpo no es un JSON", async () => {
      const casos = [
        peticion("/api/sesion", { metodo: "POST", cuerpo: {} }),
        peticion("/api/sesion", { metodo: "POST", cuerpo: { codigo: 1234 } }),
        peticion("/api/sesion", { metodo: "POST", cuerpo: ["LOBO-1234"] }),
        peticion("/api/sesion", { metodo: "POST", texto: "{mal" }),
        peticion("/api/sesion", { metodo: "POST" }),
      ];
      for (const caso of casos) {
        const respuesta = await entrar(caso);
        expect(respuesta.status).toBe(400);
        expect(await respuesta.json()).toEqual({ mensaje: "❌ Escribe el código de tu equipo." });
        expect(respuesta.headers.get("set-cookie")).toBeNull();
      }
    });

    it("429: tras muchos códigos incorrectos desde la misma dirección, ni el bueno entra", async () => {
      const ip = "172.16.0.10";
      for (let i = 0; i < 31; i++) {
        await entrar(peticion("/api/sesion", { metodo: "POST", cuerpo: { codigo: "LOBO-0000" }, ip }));
      }
      const respuesta = await entrar(
        peticion("/api/sesion", { metodo: "POST", cuerpo: { codigo: lobos.codigo }, ip }),
      );
      expect(respuesta.status).toBe(429);
      expect(respuesta.headers.get("set-cookie")).toBeNull();
    });
  });

  describe("GET /api/equipo", () => {
    it("200: con sesión, devuelve el equipo, la fase y lo que se puede hacer", async () => {
      const cookie = cookieDe(await entrarCon(lobos.codigo));
      const respuesta = await verEquipo(peticion("/api/equipo", { cookie }));
      expect(respuesta.status).toBe(200);
      expect(await respuesta.json()).toEqual({
        equipo: { id: lobos.id, nombre: "Lobos" },
        fase: "entrenamiento",
        permisos: { enviar_modelo: true, forja: true, sparring: true, bonus: false },
        forja: null,
        modeloActivoId: null,
        medallas: { facil: false, medio: false, dificil: false, leon: false },
        mensaje: "✅ Equipo Lobos.",
      });
    });

    it("la fase y los permisos cambian cuando la cambia el admin", async () => {
      const cookie = cookieDe(await entrarCon(lobos.codigo));
      await ponerFase("mercado_cerrado");
      try {
        const cuerpo = await (await verEquipo(peticion("/api/equipo", { cookie }))).json();
        expect(cuerpo.fase).toBe("mercado_cerrado");
        expect(cuerpo.permisos).toEqual({
          enviar_modelo: false,
          forja: false,
          sparring: false,
          bonus: false,
        });
      } finally {
        await ponerFase("entrenamiento");
      }
    });

    it("401: sin cookie, con una cookie inventada o manipulada", async () => {
      const buena = cookieDe(await entrarCon(lobos.codigo));
      const [datos = "", firma = ""] = buena.slice(NOMBRE_COOKIE.length + 1).split(".");
      const otroEquipo = Buffer.from(
        JSON.stringify({ tipo: "equipo", equipoId: "00000000-0000-0000-0000-000000000000", caduca: Date.now() + 60_000 }),
      ).toString("base64url");
      const cookies = [
        undefined,
        `${NOMBRE_COOKIE}=lo-que-sea`,
        `${NOMBRE_COOKIE}=${datos}.${firma.slice(0, -2)}aa`,
        `${NOMBRE_COOKIE}=${otroEquipo}.${firma}`,
      ];
      for (const cookie of cookies) {
        const respuesta = await verEquipo(peticion("/api/equipo", { cookie }));
        expect(respuesta.status, String(cookie)).toBe(401);
        expect(await respuesta.json()).toEqual({ mensaje: "🔒 Entra con el código de tu equipo." });
      }
    });

    it("401: una sesión caducada no vale", async () => {
      const haceUnDia = Date.now() - 24 * 60 * 60 * 1000;
      const valor = firmarSesion({ tipo: "equipo", equipoId: lobos.id }, SECRETO, haceUnDia);
      const respuesta = await verEquipo(peticion("/api/equipo", { cookie: `${NOMBRE_COOKIE}=${valor}` }));
      expect(respuesta.status).toBe(401);
    });

    it("401: una sesión de admin no es una sesión de equipo", async () => {
      const valor = firmarSesion({ tipo: "admin" }, SECRETO, Date.now());
      const respuesta = await verEquipo(peticion("/api/equipo", { cookie: `${NOMBRE_COOKIE}=${valor}` }));
      expect(respuesta.status).toBe(401);
    });

    it("401: si el equipo se ha borrado, su sesión deja de valer y se cierra", async () => {
      const efimero = await crearEquipoDePrueba("Efímeros");
      const cookie = cookieDe(await entrarCon(efimero.codigo));
      expect((await verEquipo(peticion("/api/equipo", { cookie }))).status).toBe(200);

      const { error } = await clienteSecreto().from("equipos").delete().eq("id", efimero.id);
      expect(error).toBeNull();

      const respuesta = await verEquipo(peticion("/api/equipo", { cookie }));
      expect(respuesta.status).toBe(401);
      expect(respuesta.headers.get("set-cookie")).toContain("Max-Age=0");
    });
  });

  describe("DELETE /api/sesion", () => {
    it("200: cierra la sesión borrando la cookie", async () => {
      const cookie = cookieDe(await entrarCon(lobos.codigo));
      const respuesta = await salir(peticion("/api/sesion", { metodo: "DELETE", cookie }));
      expect(respuesta.status).toBe(200);
      expect(await respuesta.json()).toEqual({ mensaje: "👋 Has salido." });

      const borrado = respuesta.headers.get("set-cookie") ?? "";
      expect(borrado).toMatch(new RegExp(`^${NOMBRE_COOKIE}=;`));
      expect(borrado).toContain("Max-Age=0");
      expect((await verEquipo(peticion("/api/equipo", { cookie: cookieDe(respuesta) }))).status).toBe(401);
    });

    it("200: también sin sesión abierta", async () => {
      const respuesta = await salir(peticion("/api/sesion", { metodo: "DELETE" }));
      expect(respuesta.status).toBe(200);
    });
  });
});
