import { COLUMNAS } from "@coliseo/motor";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { GET as saludar } from "@/app/api/v1/equipo/route";
import { POST as enviarModelo } from "@/app/api/v1/modelos/route";
import {
  clienteSecreto,
  crearEquipoDePrueba,
  csvDeTestOculto,
  modeloDePrueba,
  peticionDeNotebook,
  ponerFase,
  quitarTestOculto,
  subirTestOculto,
  vaciarBaseDeDatos,
} from "./ayudas";

// La API del notebook de docs/contratos.md §4.
describe("API del notebook", () => {
  const db = clienteSecreto();
  let lobos: Awaited<ReturnType<typeof crearEquipoDePrueba>>;
  let aguilas: Awaited<ReturnType<typeof crearEquipoDePrueba>>;

  beforeAll(async () => {
    await vaciarBaseDeDatos();
    lobos = await crearEquipoDePrueba("Lobos");
    aguilas = await crearEquipoDePrueba("Águilas");
  });

  beforeEach(async () => {
    const { error } = await db.from("modelos").delete().not("id", "is", null);
    expect(error).toBeNull();
    await ponerFase("entrenamiento");
    await quitarTestOculto();
  });

  const modelosDe = async (equipoId: string) => {
    const { data, error } = await db
      .from("modelos")
      .select("*")
      .eq("equipo_id", equipoId)
      .order("numero");
    expect(error).toBeNull();
    return data ?? [];
  };

  describe("GET /api/v1/equipo", () => {
    it("200: saluda al equipo del código", async () => {
      const respuesta = await saludar(peticionDeNotebook("/api/v1/equipo", { codigo: lobos.codigo }));
      expect(respuesta.status).toBe(200);
      expect(await respuesta.json()).toEqual({
        equipo: "Lobos",
        mensaje: "✅ Hola, equipo Lobos. ¡A por ello!",
      });
    });

    it("200: acepta el código en minúsculas y con espacios", async () => {
      const codigo = `  ${lobos.codigo.toLowerCase()} `;
      const respuesta = await saludar(peticionDeNotebook("/api/v1/equipo", { codigo }));
      expect(respuesta.status).toBe(200);
    });

    it("401: código que no existe, mal escrito o ausente", async () => {
      for (const codigo of ["LOBO-0000", "no-es-un-codigo", "", undefined]) {
        const respuesta = await saludar(peticionDeNotebook("/api/v1/equipo", { codigo }));
        expect(respuesta.status, String(codigo)).toBe(401);
        expect(await respuesta.json()).toEqual({
          mensaje: "❌ Ese código de equipo no existe. Revísalo en la web.",
        });
      }
    });

    it("429: tras muchos códigos incorrectos desde la misma dirección, hay que esperar", async () => {
      const ip = "172.16.0.9";
      for (let i = 0; i < 31; i++) {
        await saludar(peticionDeNotebook("/api/v1/equipo", { codigo: "LOBO-0000", ip }));
      }
      const respuesta = await saludar(peticionDeNotebook("/api/v1/equipo", { codigo: lobos.codigo, ip }));
      expect(respuesta.status).toBe(429);
      expect((await respuesta.json()).mensaje).toContain("Demasiados intentos");
      // Desde otra dirección sigue funcionando.
      const otra = await saludar(peticionDeNotebook("/api/v1/equipo", { codigo: lobos.codigo }));
      expect(otra.status).toBe(200);
    });
  });

  describe("POST /api/v1/modelos", () => {
    /** `codigo: null` envía la petición sin cabecera de código. */
    const enviar = (cuerpo: unknown, codigo: string | null = lobos.codigo) =>
      enviarModelo(peticionDeNotebook("/api/v1/modelos", { codigo: codigo ?? undefined, cuerpo }));

    it("201: guarda el modelo en la biblioteca del equipo", async () => {
      await subirTestOculto(csvDeTestOculto());
      const respuesta = await enviar(modeloDePrueba());
      expect(respuesta.status).toBe(201);
      const cuerpo = await respuesta.json();
      expect(cuerpo).toEqual({
        id: expect.any(String),
        numero: 1,
        nombre: "contraataca",
        mensaje:
          "✅ Modelo #1 «contraataca» recibido (Árbol de decisión, acierto 52 %). Ve a la web para probarlo.",
      });

      const [guardado, ...resto] = await modelosDe(lobos.id);
      expect(resto).toEqual([]);
      expect(guardado).toMatchObject({
        id: cuerpo.id,
        equipo_id: lobos.id,
        numero: 1,
        nombre: "contraataca",
        algoritmo: "arbol",
        acierto_notebook: 0.52,
        nota_test_oculto: 0.75,
      });
      expect(guardado.json).toEqual(modeloDePrueba());
      expect(guardado.tamano_bytes).toBe(Buffer.byteLength(JSON.stringify(modeloDePrueba())));
      expect(await modelosDe(aguilas.id)).toEqual([]);
    });

    it("201: sin test oculto subido, el modelo se guarda sin nota", async () => {
      const respuesta = await enviar(modeloDePrueba());
      expect(respuesta.status).toBe(201);
      expect((await modelosDe(lobos.id))[0]?.nota_test_oculto).toBeNull();
    });

    it("201: sin acierto del notebook, el mensaje no lo menciona", async () => {
      const respuesta = await enviar(modeloDePrueba({ metricas: {} }));
      expect((await respuesta.json()).mensaje).toBe(
        "✅ Modelo #1 «contraataca» recibido (Árbol de decisión). Ve a la web para probarlo.",
      );
      expect((await modelosDe(lobos.id))[0]?.acierto_notebook).toBeNull();
    });

    it("cada envío crea un modelo nuevo, con número secuencial por equipo", async () => {
      for (const nombre of ["uno", "dos", "tres"]) {
        expect((await enviar(modeloDePrueba({ nombre }))).status).toBe(201);
      }
      const deAguilas = await enviar(modeloDePrueba({ nombre: "otro" }), aguilas.codigo);
      expect((await deAguilas.json()).numero).toBe(1);

      expect((await modelosDe(lobos.id)).map((m) => [m.numero, m.nombre])).toEqual([
        [1, "uno"],
        [2, "dos"],
        [3, "tres"],
      ]);
      expect((await modelosDe(aguilas.id)).map((m) => m.numero)).toEqual([1]);
    });

    it("con envíos simultáneos no se repite ningún número", async () => {
      const respuestas = await Promise.all(
        Array.from({ length: 8 }, (_, i) => enviar(modeloDePrueba({ nombre: `a-la-vez-${i}` }))),
      );
      expect(respuestas.map((r) => r.status)).toEqual(Array(8).fill(201));
      const numeros = (await modelosDe(lobos.id)).map((m) => m.numero);
      expect(numeros).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    });

    it("si el nombre viene vacío, se genera uno", async () => {
      for (const nombre of ["", "   ", undefined]) {
        const respuesta = await enviar(modeloDePrueba({ nombre }));
        expect(respuesta.status).toBe(201);
        const { numero, nombre: generado } = await respuesta.json();
        expect(generado).toMatch(new RegExp(`^#${numero} · Árbol de decisión · \\d{2}:\\d{2}$`));
      }
    });

    it("recorta los nombres demasiado largos", async () => {
      const respuesta = await enviar(modeloDePrueba({ nombre: "x".repeat(300) }));
      expect(respuesta.status).toBe(201);
      expect((await respuesta.json()).nombre).toHaveLength(60);
    });

    it("400: el cuerpo no es un JSON", async () => {
      const respuesta = await enviarModelo(
        peticionDeNotebook("/api/v1/modelos", { codigo: lobos.codigo, texto: "{esto no es json" }),
      );
      expect(respuesta.status).toBe(400);
      expect((await respuesta.json()).mensaje).toContain("❌ El modelo no tiene el formato esperado");
    });

    it("400: faltan campos", async () => {
      const incompleto: Record<string, unknown> = { ...modeloDePrueba() };
      delete incompleto.arboles;
      const respuesta = await enviar(incompleto);
      expect(respuesta.status).toBe(400);
      expect(await respuesta.json()).toEqual({
        mensaje: "❌ El modelo no tiene el formato esperado: falta «arboles».",
      });
    });

    it("401: código de equipo inválido", async () => {
      for (const codigo of ["LOBO-0000", null]) {
        const respuesta = await enviar(modeloDePrueba(), codigo);
        expect(respuesta.status).toBe(401);
        expect(await respuesta.json()).toEqual({ mensaje: "❌ Ese código de equipo no existe." });
      }
    });

    it("403: con el mercado cerrado ya no se pueden enviar modelos", async () => {
      for (const fase of ["mercado_cerrado", "ronda_1", "bonus_1", "final", "premios"] as const) {
        await ponerFase(fase);
        const respuesta = await enviar(modeloDePrueba());
        expect(respuesta.status, fase).toBe(403);
        expect(await respuesta.json()).toEqual({
          mensaje: "⛔ El mercado está cerrado: ya no se pueden enviar modelos.",
        });
      }
    });

    it("403: antes de empezar el entrenamiento tampoco", async () => {
      await ponerFase("preparacion");
      const respuesta = await enviar(modeloDePrueba());
      expect(respuesta.status).toBe(403);
      expect((await respuesta.json()).mensaje).toContain("⛔");
    });

    it("413: más de 2 MB", async () => {
      const gordo = modeloDePrueba({ parametros: { relleno: "x".repeat(2 * 1024 * 1024) } });
      const respuesta = await enviar(gordo);
      expect(respuesta.status).toBe(413);
      expect(await respuesta.json()).toEqual({
        mensaje: "❌ El modelo es demasiado grande. Baja la profundidad o el número de árboles.",
      });
    });

    it("422: columnas distintas a las del esquema", async () => {
      const respuesta = await enviar(modeloDePrueba({ columnas: COLUMNAS.slice(0, 40) }));
      expect(respuesta.status).toBe(422);
      expect(await respuesta.json()).toEqual({
        mensaje: "❌ Las columnas no coinciden con las de la arena. Usa preparar_entradas().",
      });
    });

    it("422: límites superados", async () => {
      const arbol = modeloDePrueba().arboles[0];
      if (!arbol) throw new Error("El modelo de prueba no tiene árboles.");
      const demasiados = modeloDePrueba({ algoritmo: "bosque", arboles: Array(51).fill(arbol) });
      const respuesta = await enviar(demasiados);
      expect(respuesta.status).toBe(422);
      expect((await respuesta.json()).mensaje).toContain("supera los límites");
    });

    it("un modelo rechazado no se guarda", async () => {
      await enviar({ formato: "otro" });
      await enviar(modeloDePrueba({ columnas: [] }));
      await enviar(modeloDePrueba(), "LOBO-0000");
      await ponerFase("mercado_cerrado");
      await enviar(modeloDePrueba());
      expect(await modelosDe(lobos.id)).toEqual([]);
    });
  });
});
