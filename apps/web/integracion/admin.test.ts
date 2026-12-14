import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { POST as regenerarCodigo } from "@/app/api/admin/equipos/[id]/codigo/route";
import { DELETE as borrarEquipo } from "@/app/api/admin/equipos/[id]/route";
import { GET as listarEquipos, POST as crearEquipo } from "@/app/api/admin/equipos/route";
import { POST as recalcularNotas } from "@/app/api/admin/modelos/notas/route";
import { GET as listarModelos } from "@/app/api/admin/modelos/route";
import { POST as entrarAdmin } from "@/app/api/admin/sesion/route";
import { POST as entrar } from "@/app/api/sesion/route";
import { PUT as guardarForja } from "@/app/api/equipo/forja/route";
import { POST as luchar } from "@/app/api/equipo/sparring/route";
import { esCodigoValido } from "@/servidor/codigo-equipo";
import { NOMBRE_COOKIE } from "@/servidor/sesion";
import {
  clienteSecreto,
  CONTRASENA_ADMIN,
  cookieDeAdmin,
  cookieDeEquipo,
  crearEquipoDePrueba,
  csvDeTestOculto,
  enviarModeloDePrueba,
  peticionWeb,
  ponerFase,
  subirTestOculto,
  vaciarBaseDeDatos,
} from "./ayudas";

const SIN_ADMIN = { mensaje: "🔒 Entra con la contraseña de admin." };
const UUID_QUE_NO_EXISTE = "00000000-0000-4000-8000-000000000000";

const FORJA = {
  nombre: "Máximo",
  color1: "#b91c1c",
  color2: "#facc15",
  grito: "¡Por Roma!",
  arma: "hacha",
  armadura: "ligera",
  puntos: { fuerza: 2, velocidad: 3, defensa: 0 },
};

describe("API de admin", () => {
  const db = clienteSecreto();
  const admin = cookieDeAdmin();

  beforeEach(async () => {
    await vaciarBaseDeDatos();
  });

  const conId = (id: string) => ({ params: Promise.resolve({ id }) });

  // En `crear` y `borrar`, `null` es «sin sesión» (con `undefined` se usaría la de admin).
  const crear = (nombre: unknown, cookie: string | null = admin) =>
    crearEquipo(
      peticionWeb("/api/admin/equipos", { metodo: "POST", cuerpo: { nombre }, cookie: cookie ?? undefined }),
    );

  const lista = async () =>
    (await (await listarEquipos(peticionWeb("/api/admin/equipos", { cookie: admin }))).json()).equipos;

  const borrar = (id: string, cookie: string | null = admin) =>
    borrarEquipo(
      peticionWeb(`/api/admin/equipos/${id}`, { metodo: "DELETE", cookie: cookie ?? undefined }),
      conId(id),
    );

  const entrarConCodigo = (codigo: string) =>
    entrar(peticionWeb("/api/sesion", { metodo: "POST", cuerpo: { codigo } }));

  describe("POST /api/admin/sesion", () => {
    const entrarComoAdmin = (cuerpo: unknown, ip?: string) =>
      entrarAdmin(peticionWeb("/api/admin/sesion", { metodo: "POST", cuerpo, ip }));

    it("200: con la contraseña, abre una sesión de admin", async () => {
      const respuesta = await entrarComoAdmin({ contrasena: CONTRASENA_ADMIN });
      expect(respuesta.status).toBe(200);
      expect(await respuesta.json()).toEqual({ mensaje: "✅ Hola, admin." });

      const cookie = respuesta.headers.get("set-cookie") ?? "";
      expect(cookie).toMatch(new RegExp(`^${NOMBRE_COOKIE}=[^;]+;`));
      expect(cookie).toContain("HttpOnly");
      // Con esa cookie se entra en las rutas de admin.
      const conEsaCookie = await listarEquipos(
        peticionWeb("/api/admin/equipos", { cookie: cookie.split(";")[0] }),
      );
      expect(conEsaCookie.status).toBe(200);
    });

    it("401: contraseña incorrecta, sin abrir sesión", async () => {
      const respuesta = await entrarComoAdmin({ contrasena: "no-es-esta" });
      expect(respuesta.status).toBe(401);
      expect(await respuesta.json()).toEqual({ mensaje: "❌ Contraseña incorrecta." });
      expect(respuesta.headers.get("set-cookie")).toBeNull();
    });

    it("400: sin contraseña", async () => {
      for (const cuerpo of [{}, { contrasena: "" }, { contrasena: 1234 }]) {
        const respuesta = await entrarComoAdmin(cuerpo);
        expect(respuesta.status).toBe(400);
        expect(await respuesta.json()).toEqual({ mensaje: "❌ Escribe la contraseña de admin." });
      }
    });

    it("429: tras muchos intentos fallidos desde la misma dirección, ni la buena entra", async () => {
      const ip = "172.16.0.20";
      for (let i = 0; i < 11; i++) {
        await entrarComoAdmin({ contrasena: `intento-${i}` }, ip);
      }
      const respuesta = await entrarComoAdmin({ contrasena: CONTRASENA_ADMIN }, ip);
      expect(respuesta.status).toBe(429);
      expect(respuesta.headers.get("set-cookie")).toBeNull();
    });

    describe("sin contraseña configurada", () => {
      const hash = process.env.ADMIN_PASSWORD_HASH;
      afterEach(() => {
        process.env.ADMIN_PASSWORD_HASH = hash;
      });

      it("401: no entra nadie", async () => {
        delete process.env.ADMIN_PASSWORD_HASH;
        for (const contrasena of [CONTRASENA_ADMIN, "undefined", " "]) {
          expect((await entrarComoAdmin({ contrasena })).status).toBe(401);
        }
      });
    });
  });

  describe("solo entra el admin", () => {
    it("401: sin sesión, o con la sesión de un equipo, en las rutas de equipos y modelos", async () => {
      const equipo = await crearEquipoDePrueba("Lobos");
      const rutas: Array<[string, (cookie: string | undefined) => Promise<Response>]> = [
        ["GET equipos", (cookie) => listarEquipos(peticionWeb("/api/admin/equipos", { cookie }))],
        ["POST equipos", (cookie) => crear("Intrusos", cookie ?? null)],
        ["DELETE equipo", (cookie) => borrar(equipo.id, cookie ?? null)],
        [
          "POST código",
          (cookie) =>
            regenerarCodigo(
              peticionWeb(`/api/admin/equipos/${equipo.id}/codigo`, { metodo: "POST", cookie }),
              conId(equipo.id),
            ),
        ],
        ["GET modelos", (cookie) => listarModelos(peticionWeb("/api/admin/modelos", { cookie }))],
      ];

      for (const [nombre, llamar] of rutas) {
        for (const cookie of [undefined, cookieDeEquipo(equipo.id), `${NOMBRE_COOKIE}=inventada`]) {
          const respuesta = await llamar(cookie);
          expect(respuesta.status, `${nombre} con ${cookie ? "otra sesión" : "nada"}`).toBe(401);
          expect(await respuesta.json()).toEqual(SIN_ADMIN);
        }
      }

      // Y nada ha cambiado: el equipo sigue ahí, con su código de siempre.
      expect((await lista()).map((e: { nombre: string }) => e.nombre)).toEqual(["Lobos"]);
      expect((await entrarConCodigo(equipo.codigo)).status).toBe(200);
    });
  });

  describe("equipos", () => {
    it("201: crea un equipo y devuelve su código, que sirve para entrar", async () => {
      const respuesta = await crear("  Los   Lobos ");
      expect(respuesta.status).toBe(201);
      const cuerpo = await respuesta.json();
      expect(cuerpo).toEqual({
        equipo: { id: expect.any(String), nombre: "Los Lobos", codigo: expect.any(String) },
        mensaje: `✅ Equipo «Los Lobos» creado. Su código es ${cuerpo.equipo.codigo}.`,
      });
      expect(esCodigoValido(cuerpo.equipo.codigo)).toBe(true);

      const sesion = await entrarConCodigo(cuerpo.equipo.codigo);
      expect(sesion.status).toBe(200);
      expect((await sesion.json()).equipo).toBe("Los Lobos");
    });

    it("en la base de datos el código no se ve: solo su hash y el código cifrado", async () => {
      const { equipo } = await (await crear("Lobos")).json();
      const { data } = await db.from("equipos").select("*").eq("id", equipo.id).single();
      expect(data.codigo_cifrado).toEqual(expect.any(String));
      expect(JSON.stringify(data)).not.toContain(equipo.codigo);
      expect(JSON.stringify(data)).not.toContain(equipo.codigo.split("-")[1]);
    });

    it("el admin ve el código de cada equipo en la lista, también el nuevo tras cambiarlo", async () => {
      const { equipo } = await (await crear("Lobos")).json();
      expect((await lista())[0].codigo).toBe(equipo.codigo);

      const nuevo = await (
        await regenerarCodigo(
          peticionWeb(`/api/admin/equipos/${equipo.id}/codigo`, { metodo: "POST", cookie: admin }),
          conId(equipo.id),
        )
      ).json();
      expect((await lista())[0].codigo).toBe(nuevo.equipo.codigo);
    });

    it("un equipo sin código cifrado (creado antes) sale con el código vacío", async () => {
      const { equipo } = await (await crear("Lobos")).json();
      await db.from("equipos").update({ codigo_cifrado: null }).eq("id", equipo.id);
      expect((await lista())[0].codigo).toBeNull();
    });

    it("400: nombre vacío, demasiado largo o que no es un texto", async () => {
      for (const nombre of ["", "   ", "x".repeat(41), 7, null, undefined]) {
        const respuesta = await crear(nombre);
        expect(respuesta.status, String(nombre)).toBe(400);
        expect(await respuesta.json()).toEqual({
          mensaje: "❌ Escribe el nombre del equipo (máximo 40 caracteres).",
        });
      }
      expect(await lista()).toEqual([]);
    });

    it("409: no puede haber dos equipos con el mismo nombre", async () => {
      await crear("Lobos");
      const respuesta = await crear("Lobos");
      expect(respuesta.status).toBe(409);
      expect(await respuesta.json()).toEqual({ mensaje: "❌ Ya hay un equipo que se llama «Lobos»." });
      expect(await lista()).toHaveLength(1);
    });

    it("409: con el mercado cerrado ya no se crean equipos", async () => {
      for (const fase of ["mercado_cerrado", "ronda_1", "bonus_1", "final", "premios"] as const) {
        await ponerFase(fase);
        const respuesta = await crear(`Tardones ${fase}`);
        expect(respuesta.status, fase).toBe(409);
        expect(await respuesta.json()).toEqual({
          mensaje: "❌ Con el mercado cerrado ya no se pueden crear equipos.",
        });
      }
    });

    it("200: lista los equipos con lo que lleva hecho cada uno", async () => {
      const lobos = await crearEquipoDePrueba("Lobos");
      await crearEquipoDePrueba("Águilas");
      await ponerFase("entrenamiento");
      await enviarModeloDePrueba(lobos.codigo, { nombre: "uno" });
      const dos = await enviarModeloDePrueba(lobos.codigo, { nombre: "dos" });
      await db.from("equipos").update({ modelo_activo_id: dos.id }).eq("id", lobos.id);
      await guardarForja(
        peticionWeb("/api/equipo/forja", { metodo: "PUT", cuerpo: FORJA, cookie: cookieDeEquipo(lobos.id) }),
      );
      await luchar(
        peticionWeb("/api/equipo/sparring", {
          metodo: "POST",
          cuerpo: { bot: "facil" },
          cookie: cookieDeEquipo(lobos.id),
        }),
      );

      const respuesta = await listarEquipos(peticionWeb("/api/admin/equipos", { cookie: admin }));
      expect(respuesta.status).toBe(200);
      expect(await respuesta.json()).toEqual({
        equipos: [
          {
            id: lobos.id,
            nombre: "Lobos",
            codigo: lobos.codigo,
            creadoEn: expect.any(String),
            modelos: 2,
            modeloActivo: { numero: 2, nombre: "dos" },
            forja: { nombre: "Máximo", arma: "hacha", armadura: "ligera" },
            combatesDeSparring: 1,
          },
          {
            id: expect.any(String),
            nombre: "Águilas",
            codigo: expect.any(String),
            creadoEn: expect.any(String),
            modelos: 0,
            modeloActivo: null,
            forja: null,
            combatesDeSparring: 0,
          },
        ],
        mensaje: "👥 Hay 2 equipos.",
      });
    });

    it("200: borra un equipo con todo lo suyo", async () => {
      const lobos = await crearEquipoDePrueba("Lobos");
      await crearEquipoDePrueba("Águilas");
      await ponerFase("entrenamiento");
      await enviarModeloDePrueba(lobos.codigo);

      const respuesta = await borrar(lobos.id);
      expect(respuesta.status).toBe(200);
      expect(await respuesta.json()).toEqual({ mensaje: "🗑️ Equipo «Lobos» borrado." });

      expect((await lista()).map((e: { nombre: string }) => e.nombre)).toEqual(["Águilas"]);
      const { count } = await db.from("modelos").select("*", { count: "exact", head: true });
      expect(count).toBe(0);
      expect((await entrarConCodigo(lobos.codigo)).status).toBe(401);
    });

    it("404: borrar un equipo que no existe", async () => {
      for (const id of [UUID_QUE_NO_EXISTE, "no-es-un-uuid"]) {
        const respuesta = await borrar(id);
        expect(respuesta.status).toBe(404);
        expect(await respuesta.json()).toEqual({ mensaje: "❌ Ese equipo no existe." });
      }
    });

    it("409: con el torneo empezado no se borran equipos", async () => {
      const lobos = await crearEquipoDePrueba("Lobos");
      for (const fase of ["ronda_1", "bonus_1", "ronda_2", "bonus_2", "final", "premios"] as const) {
        await ponerFase(fase);
        const respuesta = await borrar(lobos.id);
        expect(respuesta.status, fase).toBe(409);
        expect(await respuesta.json()).toEqual({
          mensaje: "❌ Con el torneo empezado no se pueden borrar equipos. Si hace falta, reinicia.",
        });
      }
      expect(await lista()).toHaveLength(1);
    });

    it("200: un código nuevo sustituye al anterior", async () => {
      const lobos = await crearEquipoDePrueba("Lobos");
      const respuesta = await regenerarCodigo(
        peticionWeb(`/api/admin/equipos/${lobos.id}/codigo`, { metodo: "POST", cookie: admin }),
        conId(lobos.id),
      );
      expect(respuesta.status).toBe(200);
      const cuerpo = await respuesta.json();
      expect(cuerpo).toEqual({
        equipo: { id: lobos.id, nombre: "Lobos", codigo: expect.any(String) },
        mensaje: `✅ Código nuevo de «Lobos»: ${cuerpo.equipo.codigo}. El anterior ya no vale.`,
      });
      expect(cuerpo.equipo.codigo).not.toBe(lobos.codigo);
      expect(esCodigoValido(cuerpo.equipo.codigo)).toBe(true);

      expect((await entrarConCodigo(lobos.codigo)).status).toBe(401);
      expect((await entrarConCodigo(cuerpo.equipo.codigo)).status).toBe(200);
    });

    it("404: código nuevo para un equipo que no existe", async () => {
      const respuesta = await regenerarCodigo(
        peticionWeb(`/api/admin/equipos/${UUID_QUE_NO_EXISTE}/codigo`, { metodo: "POST", cookie: admin }),
        conId(UUID_QUE_NO_EXISTE),
      );
      expect(respuesta.status).toBe(404);
    });
  });

  describe("GET /api/admin/modelos", () => {
    it("200: todos los modelos de todos los equipos, de mejor a peor nota en el test oculto", async () => {
      const lobos = await crearEquipoDePrueba("Lobos");
      const aguilas = await crearEquipoDePrueba("Águilas");
      await ponerFase("entrenamiento");
      // Sin test oculto todavía: este modelo queda sin nota.
      await enviarModeloDePrueba(lobos.codigo, { nombre: "sin-nota" });
      await subirTestOculto(csvDeTestOculto());
      // Acierta 3 de 4.
      await enviarModeloDePrueba(aguilas.codigo, { nombre: "bueno" });
      // Siempre Atacar: en ese test no acierta ninguna.
      await enviarModeloDePrueba(lobos.codigo, {
        nombre: "malo",
        arboles: [{ feature: [-1], umbral: [0], izq: [-1], der: [-1], valor: [[1, 0, 0]] }],
      });

      const respuesta = await listarModelos(peticionWeb("/api/admin/modelos", { cookie: admin }));
      expect(respuesta.status).toBe(200);
      const cuerpo = await respuesta.json();
      expect(
        cuerpo.modelos.map((m: Record<string, unknown>) => [m.equipo, m.numero, m.nombre, m.notaTestOculto, m.activo]),
      ).toEqual([
        ["Águilas", 1, "bueno", 0.75, true],
        ["Lobos", 2, "malo", 0, false],
        ["Lobos", 1, "sin-nota", null, true],
      ]);
      expect(cuerpo.modelos[0]).toEqual({
        id: expect.any(String),
        equipoId: aguilas.id,
        equipo: "Águilas",
        numero: 1,
        nombre: "bueno",
        algoritmo: "arbol",
        nombreAlgoritmo: "Árbol de decisión",
        aciertoNotebook: 0.52,
        notaTestOculto: 0.75,
        creadoEn: expect.any(String),
        activo: true,
      });
      expect(cuerpo.mensaje).toBe("📚 Hay 3 modelos.");
    });
  });

  describe("POST /api/admin/modelos/notas", () => {
    const recalcular = (cookie?: string) =>
      recalcularNotas(peticionWeb("/api/admin/modelos/notas", { metodo: "POST", cookie }));

    const notas = async () => {
      const { data, error } = await db.from("modelos").select("nombre, nota_test_oculto").order("nombre");
      if (error) throw new Error(error.message);
      return data.map((modelo) => [modelo.nombre, modelo.nota_test_oculto]);
    };

    /** Sube un archivo al almacén como se haría a mano desde Supabase: el servidor no se entera. */
    const subirSinAvisar = async (csv: string) => {
      const { error } = await db.storage
        .from("privado")
        .upload("test_oculto.csv", csv, { upsert: true, contentType: "text/csv" });
      if (error) throw new Error(error.message);
    };

    it("401: sin sesión de admin", async () => {
      const respuesta = await recalcular();
      expect(respuesta.status).toBe(401);
      expect(await respuesta.json()).toEqual(SIN_ADMIN);
    });

    it("409: si no hay test oculto en el almacén, lo dice y no toca las notas", async () => {
      const lobos = await crearEquipoDePrueba("Lobos");
      await ponerFase("entrenamiento");
      await enviarModeloDePrueba(lobos.codigo, { nombre: "sin-nota" });

      const respuesta = await recalcular(admin);
      expect(respuesta.status).toBe(409);
      expect(await respuesta.json()).toEqual({
        mensaje: "❌ Todavía no hay test oculto en el almacén. Súbelo y vuelve a pulsar el botón.",
      });
      expect(await notas()).toEqual([["sin-nota", null]]);
    });

    it("200: pone nota a los modelos que llegaron antes de subir el test oculto", async () => {
      const lobos = await crearEquipoDePrueba("Lobos");
      const aguilas = await crearEquipoDePrueba("Águilas");
      await ponerFase("entrenamiento");
      await enviarModeloDePrueba(lobos.codigo, { nombre: "bueno" });
      await enviarModeloDePrueba(aguilas.codigo, {
        nombre: "malo",
        arboles: [{ feature: [-1], umbral: [0], izq: [-1], der: [-1], valor: [[1, 0, 0]] }],
      });
      expect(await notas()).toEqual([["bueno", null], ["malo", null]]);

      await subirSinAvisar(csvDeTestOculto());
      const respuesta = await recalcular(admin);

      expect(respuesta.status).toBe(200);
      expect(await respuesta.json()).toEqual({
        modelos: 2,
        filas: 4,
        mensaje: "✅ Notas recalculadas: 2 modelos, con un test oculto de 4 filas.",
      });
      expect(await notas()).toEqual([["bueno", 0.75], ["malo", 0]]);
    });

    it("200: si se cambia el test oculto, las notas pasan a ser las del nuevo", async () => {
      const lobos = await crearEquipoDePrueba("Lobos");
      await ponerFase("entrenamiento");
      await subirTestOculto(csvDeTestOculto());
      await enviarModeloDePrueba(lobos.codigo, { nombre: "bueno" });
      expect(await notas()).toEqual([["bueno", 0.75]]);

      // Solo las dos primeras filas: un acierto y un fallo.
      const [cabecera, primera, segunda] = csvDeTestOculto().split("\n");
      await subirSinAvisar(`${cabecera}\n${primera}\n${segunda}\n`);
      const respuesta = await recalcular(admin);

      expect(respuesta.status).toBe(200);
      expect(await respuesta.json()).toEqual({
        modelos: 1,
        filas: 2,
        mensaje: "✅ Notas recalculadas: 1 modelo, con un test oculto de 2 filas.",
      });
      expect(await notas()).toEqual([["bueno", 0.5]]);
    });

    it("200: sin modelos no hay nada que recalcular, pero dice que el test oculto está", async () => {
      await subirSinAvisar(csvDeTestOculto());
      const respuesta = await recalcular(admin);
      expect(respuesta.status).toBe(200);
      expect(await respuesta.json()).toEqual({
        modelos: 0,
        filas: 4,
        mensaje: "✅ El test oculto está en su sitio (4 filas). Todavía no hay modelos.",
      });
    });
  });
});
