import {
  decisorDeModelo,
  gladiadorDeBot,
  resumenDe,
  simularCombate,
  statsDe,
  type Gladiador,
} from "@coliseo/motor";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PUT as guardarForja } from "@/app/api/equipo/forja/route";
import { PUT as elegirActivo } from "@/app/api/equipo/modelo-activo/route";
import { PATCH as renombrar } from "@/app/api/equipo/modelos/[id]/route";
import { GET as verBiblioteca } from "@/app/api/equipo/modelos/route";
import { GET as verEquipo } from "@/app/api/equipo/route";
import { POST as luchar } from "@/app/api/equipo/sparring/route";
import { FASES } from "@/servidor/fases";
import { modeloDeReferencia } from "@/servidor/modelo-de-referencia";
import {
  clienteSecreto,
  cookieDeEquipo,
  crearEquipoDePrueba,
  enviarModeloDePrueba,
  modeloDePrueba,
  peticionWeb,
  ponerFase,
  vaciarBaseDeDatos,
} from "./ayudas";

type EquipoDePrueba = Awaited<ReturnType<typeof crearEquipoDePrueba>>;

const FORJA = {
  nombre: "Máximo",
  color1: "#b91c1c",
  color2: "#facc15",
  grito: "¡Por Roma!",
  arma: "hacha",
  armadura: "ligera",
  puntos: { fuerza: 2, velocidad: 3, defensa: 0 },
};

const SIN_SESION = { mensaje: "🔒 Entra con el código de tu equipo." };
const NO_ES_TUYO = { mensaje: "❌ Ese modelo no está en tu biblioteca." };
const UUID_QUE_NO_EXISTE = "00000000-0000-4000-8000-000000000000";

/** Fases en las que la forja, el modelo activo y el sparring están cerrados. */
const FASES_CERRADAS = FASES.filter((fase) => fase !== "entrenamiento");

describe("API del equipo", () => {
  const db = clienteSecreto();
  let lobos: EquipoDePrueba;
  let aguilas: EquipoDePrueba;

  // Cada test empieza con dos equipos recién creados, sin modelos ni forja, y en entrenamiento.
  beforeAll(async () => {
    await vaciarBaseDeDatos();
  });
  beforeEach(async () => {
    const { error } = await db.from("equipos").delete().not("id", "is", null);
    expect(error).toBeNull();
    lobos = await crearEquipoDePrueba("Lobos");
    aguilas = await crearEquipoDePrueba("Águilas");
    await ponerFase("entrenamiento");
  });

  const como = (equipo: EquipoDePrueba | null) => (equipo ? cookieDeEquipo(equipo.id) : undefined);

  const biblioteca = (equipo: EquipoDePrueba | null) =>
    verBiblioteca(peticionWeb("/api/equipo/modelos", { cookie: como(equipo) }));

  const cambiarNombre = (equipo: EquipoDePrueba | null, id: string, cuerpo: unknown) =>
    renombrar(peticionWeb(`/api/equipo/modelos/${id}`, { metodo: "PATCH", cuerpo, cookie: como(equipo) }), {
      params: Promise.resolve({ id }),
    });

  const activar = (equipo: EquipoDePrueba | null, cuerpo: unknown) =>
    elegirActivo(peticionWeb("/api/equipo/modelo-activo", { metodo: "PUT", cuerpo, cookie: como(equipo) }));

  const forjar = (equipo: EquipoDePrueba | null, cuerpo: unknown = FORJA) =>
    guardarForja(peticionWeb("/api/equipo/forja", { metodo: "PUT", cuerpo, cookie: como(equipo) }));

  const pelear = (equipo: EquipoDePrueba | null, cuerpo: unknown) =>
    luchar(peticionWeb("/api/equipo/sparring", { metodo: "POST", cuerpo, cookie: como(equipo) }));

  const estado = async (equipo: EquipoDePrueba) =>
    (await verEquipo(peticionWeb("/api/equipo", { cookie: como(equipo) }))).json();

  describe("GET /api/equipo/modelos (biblioteca)", () => {
    it("200: sin modelos, la biblioteca está vacía", async () => {
      const respuesta = await biblioteca(lobos);
      expect(respuesta.status).toBe(200);
      expect(await respuesta.json()).toEqual({
        modelos: [],
        modeloActivoId: null,
        mensaje: "📚 Todavía no has enviado ningún modelo.",
      });
    });

    it("200: lista los modelos del equipo, el más reciente primero, sin el JSON del modelo", async () => {
      const uno = await enviarModeloDePrueba(lobos.codigo, { nombre: "uno" });
      const dos = await enviarModeloDePrueba(lobos.codigo, { nombre: "dos", metricas: {} });

      const respuesta = await biblioteca(lobos);
      expect(respuesta.status).toBe(200);
      const cuerpo = await respuesta.json();
      expect(cuerpo).toEqual({
        modelos: [
          {
            id: dos.id,
            numero: 2,
            nombre: "dos",
            algoritmo: "arbol",
            nombreAlgoritmo: "Árbol de decisión",
            aciertoNotebook: null,
            notaTestOculto: null,
            creadoEn: expect.any(String),
            activo: false,
          },
          {
            id: uno.id,
            numero: 1,
            nombre: "uno",
            algoritmo: "arbol",
            nombreAlgoritmo: "Árbol de decisión",
            aciertoNotebook: 0.52,
            notaTestOculto: null,
            creadoEn: expect.any(String),
            activo: true,
          },
        ],
        modeloActivoId: uno.id,
        mensaje: "📚 Tienes 2 modelos en la biblioteca.",
      });
      expect(Number.isNaN(Date.parse(cuerpo.modelos[0].creadoEn))).toBe(false);
    });

    it("el primer modelo enviado queda como activo; los siguientes no lo cambian", async () => {
      const uno = await enviarModeloDePrueba(lobos.codigo);
      await enviarModeloDePrueba(lobos.codigo);
      expect((await (await biblioteca(lobos)).json()).modeloActivoId).toBe(uno.id);
    });

    it("aislamiento: cada equipo solo ve sus modelos", async () => {
      await enviarModeloDePrueba(lobos.codigo, { nombre: "de-lobos" });
      const deAguilas = await enviarModeloDePrueba(aguilas.codigo, { nombre: "de-aguilas" });

      const cuerpo = await (await biblioteca(aguilas)).json();
      expect(cuerpo.modelos.map((m: { nombre: string }) => m.nombre)).toEqual(["de-aguilas"]);
      expect(cuerpo.modeloActivoId).toBe(deAguilas.id);
    });

    it("se puede consultar en cualquier fase", async () => {
      await enviarModeloDePrueba(lobos.codigo);
      for (const fase of FASES_CERRADAS) {
        await ponerFase(fase);
        const respuesta = await biblioteca(lobos);
        expect(respuesta.status, fase).toBe(200);
        expect((await respuesta.json()).modelos).toHaveLength(1);
      }
    });

    it("401: sin sesión", async () => {
      const respuesta = await biblioteca(null);
      expect(respuesta.status).toBe(401);
      expect(await respuesta.json()).toEqual(SIN_SESION);
    });
  });

  describe("PATCH /api/equipo/modelos/:id (renombrar)", () => {
    it("200: cambia el nombre del modelo", async () => {
      const modelo = await enviarModeloDePrueba(lobos.codigo, { nombre: "viejo" });
      const respuesta = await cambiarNombre(lobos, modelo.id, { nombre: "  bosque   profundo " });
      expect(respuesta.status).toBe(200);
      expect(await respuesta.json()).toEqual({
        modelo: { id: modelo.id, numero: 1, nombre: "bosque profundo" },
        mensaje: "✅ El modelo #1 ahora se llama «bosque profundo».",
      });
      const cuerpo = await (await biblioteca(lobos)).json();
      expect(cuerpo.modelos[0].nombre).toBe("bosque profundo");
    });

    it("400: nombre vacío, demasiado largo o que no es un texto", async () => {
      const modelo = await enviarModeloDePrueba(lobos.codigo, { nombre: "intacto" });
      const casos: [unknown, string][] = [
        [{ nombre: "" }, "❌ Escribe un nombre para el modelo."],
        [{ nombre: "    " }, "❌ Escribe un nombre para el modelo."],
        [{ nombre: 7 }, "❌ Escribe un nombre para el modelo."],
        [{}, "❌ Escribe un nombre para el modelo."],
        [{ nombre: "x".repeat(61) }, "❌ El nombre no puede tener más de 60 caracteres."],
      ];
      for (const [cuerpo, mensaje] of casos) {
        const respuesta = await cambiarNombre(lobos, modelo.id, cuerpo);
        expect(respuesta.status, JSON.stringify(cuerpo)).toBe(400);
        expect(await respuesta.json()).toEqual({ mensaje });
      }
      expect((await (await biblioteca(lobos)).json()).modelos[0].nombre).toBe("intacto");
    });

    it("404: aislamiento, no se puede renombrar el modelo de otro equipo", async () => {
      const deLobos = await enviarModeloDePrueba(lobos.codigo, { nombre: "de-lobos" });
      const respuesta = await cambiarNombre(aguilas, deLobos.id, { nombre: "robado" });
      expect(respuesta.status).toBe(404);
      expect(await respuesta.json()).toEqual(NO_ES_TUYO);
      expect((await (await biblioteca(lobos)).json()).modelos[0].nombre).toBe("de-lobos");
    });

    it("404: el modelo no existe o el identificador no es válido", async () => {
      for (const id of [UUID_QUE_NO_EXISTE, "no-es-un-uuid", "1"]) {
        const respuesta = await cambiarNombre(lobos, id, { nombre: "da igual" });
        expect(respuesta.status, id).toBe(404);
        expect(await respuesta.json()).toEqual(NO_ES_TUYO);
      }
    });

    it("403: fuera del entrenamiento no se puede renombrar", async () => {
      const modelo = await enviarModeloDePrueba(lobos.codigo, { nombre: "intacto" });
      for (const fase of FASES_CERRADAS) {
        await ponerFase(fase);
        const respuesta = await cambiarNombre(lobos, modelo.id, { nombre: "tarde" });
        expect(respuesta.status, fase).toBe(403);
        expect((await respuesta.json()).mensaje).toContain("⛔");
      }
      expect((await (await biblioteca(lobos)).json()).modelos[0].nombre).toBe("intacto");
    });

    it("401: sin sesión", async () => {
      const modelo = await enviarModeloDePrueba(lobos.codigo);
      const respuesta = await cambiarNombre(null, modelo.id, { nombre: "anónimo" });
      expect(respuesta.status).toBe(401);
    });
  });

  describe("PUT /api/equipo/modelo-activo", () => {
    it("200: elige con qué modelo lucha el gladiador", async () => {
      const uno = await enviarModeloDePrueba(lobos.codigo, { nombre: "uno" });
      const dos = await enviarModeloDePrueba(lobos.codigo, { nombre: "dos" });

      const respuesta = await activar(lobos, { modeloId: dos.id });
      expect(respuesta.status).toBe(200);
      expect(await respuesta.json()).toEqual({
        modeloActivoId: dos.id,
        mensaje: "✅ Tu gladiador luchará con el modelo #2 «dos».",
      });

      const cuerpo = await (await biblioteca(lobos)).json();
      expect(cuerpo.modeloActivoId).toBe(dos.id);
      expect(cuerpo.modelos.map((m: { id: string; activo: boolean }) => [m.id, m.activo])).toEqual([
        [dos.id, true],
        [uno.id, false],
      ]);
    });

    it("404: aislamiento, no se puede activar el modelo de otro equipo", async () => {
      const deLobos = await enviarModeloDePrueba(lobos.codigo);
      const mio = await enviarModeloDePrueba(aguilas.codigo);

      const respuesta = await activar(aguilas, { modeloId: deLobos.id });
      expect(respuesta.status).toBe(404);
      expect(await respuesta.json()).toEqual(NO_ES_TUYO);
      expect((await (await biblioteca(aguilas)).json()).modeloActivoId).toBe(mio.id);
    });

    it("la base de datos tampoco deja activar el modelo de otro equipo", async () => {
      const deLobos = await enviarModeloDePrueba(lobos.codigo);
      const { error } = await db.from("equipos").update({ modelo_activo_id: deLobos.id }).eq("id", aguilas.id);
      expect(error).not.toBeNull();
    });

    it("404: el modelo no existe o el identificador no es válido", async () => {
      await enviarModeloDePrueba(lobos.codigo);
      for (const modeloId of [UUID_QUE_NO_EXISTE, "no-es-un-uuid"]) {
        const respuesta = await activar(lobos, { modeloId });
        expect(respuesta.status).toBe(404);
        expect(await respuesta.json()).toEqual(NO_ES_TUYO);
      }
    });

    it("400: falta el modelo", async () => {
      for (const cuerpo of [{}, { modeloId: 3 }, { modeloId: null }]) {
        const respuesta = await activar(lobos, cuerpo);
        expect(respuesta.status).toBe(400);
        expect(await respuesta.json()).toEqual({ mensaje: "❌ Elige un modelo de tu biblioteca." });
      }
    });

    it("403: fuera del entrenamiento no se puede cambiar", async () => {
      const uno = await enviarModeloDePrueba(lobos.codigo);
      const dos = await enviarModeloDePrueba(lobos.codigo);
      for (const fase of FASES_CERRADAS) {
        await ponerFase(fase);
        const respuesta = await activar(lobos, { modeloId: dos.id });
        expect(respuesta.status, fase).toBe(403);
      }
      expect((await (await biblioteca(lobos)).json()).modeloActivoId).toBe(uno.id);
    });

    it("401: sin sesión", async () => {
      const modelo = await enviarModeloDePrueba(lobos.codigo);
      expect((await activar(null, { modeloId: modelo.id })).status).toBe(401);
    });
  });

  describe("PUT /api/equipo/forja", () => {
    const forjaGuardada = {
      ...FORJA,
      // Hacha (12/9/0) + Ligera (0/+4/3) + puntos (2/3/0)
      stats: { fuerza: 14, velocidad: 16, defensa: 3 },
    };

    it("200: guarda la forja y devuelve los stats que resultan", async () => {
      const respuesta = await forjar(lobos);
      expect(respuesta.status).toBe(200);
      expect(await respuesta.json()).toEqual({
        forja: forjaGuardada,
        mensaje: "✅ Forja guardada: «Máximo» está listo para luchar.",
      });
      expect(forjaGuardada.stats).toEqual(statsDe("hacha", "ligera", FORJA.puntos));
      expect((await estado(lobos)).forja).toEqual(forjaGuardada);
    });

    it("200: se puede volver a forjar las veces que haga falta", async () => {
      await forjar(lobos);
      const otra = { ...FORJA, nombre: "Espartaco", arma: "lanza", puntos: { fuerza: 0, velocidad: 0, defensa: 5 } };
      const respuesta = await forjar(lobos, otra);
      expect(respuesta.status).toBe(200);
      expect((await estado(lobos)).forja).toMatchObject({ nombre: "Espartaco", arma: "lanza" });
      const { count } = await db.from("forjas").select("*", { count: "exact", head: true });
      expect(count).toBe(1);
    });

    it("limpia los textos: espacios de más, mayúsculas en los colores y grito opcional", async () => {
      const respuesta = await forjar(lobos, {
        ...FORJA,
        nombre: "  Máximo   Décimo  ",
        color1: "#B91C1C",
        grito: undefined,
      });
      expect(respuesta.status).toBe(200);
      expect((await respuesta.json()).forja).toMatchObject({
        nombre: "Máximo Décimo",
        color1: "#b91c1c",
        grito: "",
      });
    });

    it("400: datos que no valen, con un mensaje que dice qué arreglar", async () => {
      const casos: [Record<string, unknown>, string][] = [
        [{ nombre: "" }, "❌ Ponle un nombre a tu gladiador (máximo 30 caracteres)."],
        [{ nombre: "x".repeat(31) }, "❌ Ponle un nombre a tu gladiador (máximo 30 caracteres)."],
        [{ nombre: 5 }, "❌ Ponle un nombre a tu gladiador (máximo 30 caracteres)."],
        [{ color1: "rojo" }, "❌ Elige los dos colores de tu gladiador."],
        [{ color2: "#12345" }, "❌ Elige los dos colores de tu gladiador."],
        [{ color2: undefined }, "❌ Elige los dos colores de tu gladiador."],
        [{ grito: "a".repeat(81) }, "❌ El grito de guerra no puede tener más de 80 caracteres."],
        [{ grito: 9 }, "❌ El grito de guerra no puede tener más de 80 caracteres."],
        [{ arma: "bazuca" }, "❌ Elige un arma: espada, lanza, hacha o tridente."],
        [{ armadura: "de oro" }, "❌ Elige una armadura: ligera, media o pesada."],
        [
          { puntos: { fuerza: 5, velocidad: 5, defensa: 5 } },
          "❌ Tienes que repartir exactamente 5 puntos (has repartido 15).",
        ],
        [
          { puntos: { fuerza: -5, velocidad: 5, defensa: 5 } },
          "❌ Los puntos de Fuerza, Velocidad y Defensa tienen que ser números enteros, de 0 en adelante.",
        ],
      ];
      for (const [cambio, mensaje] of casos) {
        const respuesta = await forjar(lobos, { ...FORJA, ...cambio });
        expect(respuesta.status, JSON.stringify(cambio)).toBe(400);
        expect(await respuesta.json()).toEqual({ mensaje });
      }
      expect((await estado(lobos)).forja).toBeNull();
    });

    it("400: el cuerpo no es un JSON", async () => {
      const respuesta = await guardarForja(
        peticionWeb("/api/equipo/forja", { metodo: "PUT", texto: "{mal", cookie: como(lobos) }),
      );
      expect(respuesta.status).toBe(400);
    });

    it("aislamiento: la forja se guarda en el equipo de la sesión, venga lo que venga en el cuerpo", async () => {
      const respuesta = await forjar(aguilas, { ...FORJA, equipoId: lobos.id, equipo_id: lobos.id });
      expect(respuesta.status).toBe(200);
      expect((await estado(aguilas)).forja).not.toBeNull();
      expect((await estado(lobos)).forja).toBeNull();
    });

    it("403: fuera del entrenamiento no se puede forjar", async () => {
      for (const fase of FASES_CERRADAS) {
        await ponerFase(fase);
        const respuesta = await forjar(lobos);
        expect(respuesta.status, fase).toBe(403);
        expect((await respuesta.json()).mensaje).toContain("⛔");
      }
      await ponerFase("entrenamiento");
      expect((await estado(lobos)).forja).toBeNull();
    });

    it("401: sin sesión", async () => {
      expect((await forjar(null)).status).toBe(401);
    });
  });

  describe("GET /api/equipo (estado)", () => {
    it("recién creado: sin forja, sin modelo activo y sin medallas", async () => {
      expect(await estado(lobos)).toMatchObject({
        equipo: { id: lobos.id, nombre: "Lobos" },
        forja: null,
        modeloActivoId: null,
        medallas: { facil: false, medio: false, dificil: false, leon: false },
      });
    });
  });

  describe("POST /api/equipo/sparring", () => {
    /** El gladiador de los Lobos tal como lo monta el servidor: su forja y un modelo. */
    const gladiadorDeLobos = (cambios: Parameters<typeof modeloDePrueba>[0] = {}): Gladiador => ({
      id: lobos.id,
      nombre: FORJA.nombre,
      arma: "hacha",
      armadura: "ligera",
      puntos: FORJA.puntos,
      decisor: decisorDeModelo(modeloDePrueba(cambios)),
    });

    it("201: simula el combate con el modelo activo, lo guarda y devuelve el registro", async () => {
      const modelo = await enviarModeloDePrueba(lobos.codigo, { nombre: "contraataca" });
      await forjar(lobos);

      const respuesta = await pelear(lobos, { bot: "facil" });
      expect(respuesta.status).toBe(201);
      const cuerpo = await respuesta.json();

      // El combate es exactamente el que da el motor con esa semilla.
      const registro = simularCombate(gladiadorDeLobos(), gladiadorDeBot("facil"), {
        semilla: cuerpo.semilla,
      });
      const resumen = resumenDe(registro, "a");
      expect(cuerpo).toEqual({
        id: expect.any(String),
        bot: "facil",
        semilla: expect.any(Number),
        ...resumen,
        registro,
        gladiador: {
          nombre: "Máximo",
          color1: "#b91c1c",
          color2: "#facc15",
          grito: "¡Por Roma!",
          arma: "hacha",
          armadura: "ligera",
          stats: { fuerza: 14, velocidad: 16, defensa: 3 },
          esLeon: false,
        },
        rival: {
          nombre: "Bot fácil",
          arma: "espada",
          armadura: "ligera",
          stats: { fuerza: 15, velocidad: 15, defensa: 3 },
          esLeon: false,
        },
        modelo: { id: modelo.id, numero: 1, nombre: "contraataca" },
        medallas: { facil: resumen.resultado === "victoria", medio: false, dificil: false, leon: false },
        medallaNueva: resumen.resultado === "victoria",
        mensaje: expect.any(String),
      });
      expect(Number.isInteger(cuerpo.semilla)).toBe(true);

      const { data } = await db.from("sparring").select("*");
      expect(data).toEqual([
        {
          id: cuerpo.id,
          equipo_id: lobos.id,
          modelo_id: modelo.id,
          bot: "facil",
          semilla: cuerpo.semilla,
          resultado: resumen.resultado,
          vida_final: resumen.vidaFinal,
          turnos: resumen.turnos,
          aciertos: resumen.aciertos,
          creado_en: expect.any(String),
        },
      ]);
    });

    it("el mensaje cuenta el resultado, la vida y las jugadas acertadas", async () => {
      await enviarModeloDePrueba(lobos.codigo);
      await forjar(lobos);
      const cuerpo = await (await pelear(lobos, { bot: "facil" })).json();
      const jugadas = `tu modelo acertó ${cuerpo.aciertos} de ${cuerpo.turnos} jugadas`;
      const esperado = {
        victoria: `🏆 ¡Victoria contra el Bot fácil! Te quedan ${cuerpo.vidaFinal} de vida y ${jugadas}. 🏅 ¡Medalla nueva!`,
        derrota: `💀 Derrota contra el Bot fácil: ${jugadas}.`,
        empate: `🤝 Empate contra el Bot fácil: ${jugadas}.`,
      }[cuerpo.resultado as "victoria" | "derrota" | "empate"];
      expect(cuerpo.mensaje).toBe(esperado);
    });

    it("cada combate usa una semilla nueva", async () => {
      await enviarModeloDePrueba(lobos.codigo);
      await forjar(lobos);
      const semillas = new Set<number>();
      for (let i = 0; i < 5; i++) {
        semillas.add((await (await pelear(lobos, { bot: "medio" })).json()).semilla);
      }
      expect(semillas.size).toBe(5);
    });

    it("201: contra el medio, el difícil y el león", async () => {
      await enviarModeloDePrueba(lobos.codigo);
      await forjar(lobos);

      for (const bot of ["medio", "dificil", "leon"] as const) {
        const respuesta = await pelear(lobos, { bot });
        expect(respuesta.status, bot).toBe(201);
        const cuerpo = await respuesta.json();
        const registro = simularCombate(gladiadorDeLobos(), gladiadorDeBot(bot, modeloDeReferencia()), {
          semilla: cuerpo.semilla,
        });
        expect(cuerpo.registro, bot).toEqual(registro);
        expect(cuerpo.rival.esLeon).toBe(bot === "leon");
      }

      const leon = await (await pelear(lobos, { bot: "leon" })).json();
      expect(leon.rival).toEqual({
        nombre: "León",
        arma: null,
        armadura: null,
        stats: { fuerza: 12, velocidad: 10, defensa: 6 },
        esLeon: true,
      });
      // El león empieza con 1,5 veces la vida de un gladiador.
      expect(leon.registro.vidaInicial).toEqual({ a: 200, b: 300 });
    });

    it("201: se puede luchar con cualquier modelo de la biblioteca, sin cambiar el activo", async () => {
      const activo = await enviarModeloDePrueba(lobos.codigo, { nombre: "activo" });
      // Este otro modelo siempre ataca: una sola hoja.
      const siempreAtaca = {
        nombre: "siempre-ataca",
        arboles: [{ feature: [-1], umbral: [0], izq: [-1], der: [-1], valor: [[1, 0, 0]] }],
      };
      const otro = await enviarModeloDePrueba(lobos.codigo, siempreAtaca);
      await forjar(lobos);

      const cuerpo = await (await pelear(lobos, { bot: "facil", modeloId: otro.id })).json();
      expect(cuerpo.modelo).toEqual({ id: otro.id, numero: 2, nombre: "siempre-ataca" });
      const registro = simularCombate(gladiadorDeLobos(siempreAtaca), gladiadorDeBot("facil"), {
        semilla: cuerpo.semilla,
      });
      expect(cuerpo.registro).toEqual(registro);
      expect(cuerpo.registro.turnos.every((turno: { a: { accion: string } }) => turno.a.accion === "atacar")).toBe(true);
      expect((await estado(lobos)).modeloActivoId).toBe(activo.id);
    });

    it("las medallas se ganan venciendo a cada bot y no se pierden", async () => {
      await enviarModeloDePrueba(lobos.codigo);
      await forjar(lobos);
      const fila = { equipo_id: lobos.id, semilla: 1, vida_final: 50, turnos: 20, aciertos: 10 };
      const { data: modelos } = await db.from("modelos").select("id").eq("equipo_id", lobos.id);
      const modeloId = modelos?.[0]?.id;

      // Una derrota y un empate no dan medalla; una victoria, sí.
      const { error } = await db.from("sparring").insert([
        { ...fila, modelo_id: modeloId, bot: "medio", resultado: "derrota", vida_final: 0 },
        { ...fila, modelo_id: modeloId, bot: "dificil", resultado: "empate" },
        { ...fila, modelo_id: modeloId, bot: "leon", resultado: "victoria" },
      ]);
      expect(error).toBeNull();
      expect((await estado(lobos)).medallas).toEqual({ facil: false, medio: false, dificil: false, leon: true });

      // Perder después contra el león no quita la medalla.
      await db.from("sparring").insert({ ...fila, modelo_id: modeloId, bot: "leon", resultado: "derrota" });
      const cuerpo = await (await pelear(lobos, { bot: "leon" })).json();
      expect(cuerpo.medallas.leon).toBe(true);
      expect(cuerpo.medallaNueva).toBe(false);

      // Las medallas son de cada equipo.
      expect((await estado(aguilas)).medallas).toEqual({ facil: false, medio: false, dificil: false, leon: false });
    });

    it("400: rival que no existe", async () => {
      await enviarModeloDePrueba(lobos.codigo);
      await forjar(lobos);
      for (const cuerpo of [{ bot: "dragon" }, {}, { bot: 3 }]) {
        const respuesta = await pelear(lobos, cuerpo);
        expect(respuesta.status).toBe(400);
        expect(await respuesta.json()).toEqual({
          mensaje: "❌ Elige un rival: fácil, medio, difícil o el león.",
        });
      }
    });

    it("409: sin forja o sin modelos todavía no se puede luchar", async () => {
      const sinNada = await pelear(lobos, { bot: "facil" });
      expect(sinNada.status).toBe(409);
      expect(await sinNada.json()).toEqual({
        mensaje: "❌ Antes de luchar, envía un modelo desde el notebook.",
      });

      await enviarModeloDePrueba(lobos.codigo);
      const sinForja = await pelear(lobos, { bot: "facil" });
      expect(sinForja.status).toBe(409);
      expect(await sinForja.json()).toEqual({ mensaje: "❌ Antes de luchar, forja tu gladiador." });

      const { count } = await db.from("sparring").select("*", { count: "exact", head: true });
      expect(count).toBe(0);
    });

    it("404: aislamiento, no se puede luchar con el modelo de otro equipo", async () => {
      const deLobos = await enviarModeloDePrueba(lobos.codigo);
      await enviarModeloDePrueba(aguilas.codigo);
      await forjar(aguilas);

      for (const modeloId of [deLobos.id, UUID_QUE_NO_EXISTE, "no-es-un-uuid", 7]) {
        const respuesta = await pelear(aguilas, { bot: "facil", modeloId });
        expect(respuesta.status, String(modeloId)).toBe(404);
        expect(await respuesta.json()).toEqual(NO_ES_TUYO);
      }
      const { count } = await db.from("sparring").select("*", { count: "exact", head: true });
      expect(count).toBe(0);
    });

    it("403: fuera del entrenamiento no hay sparring", async () => {
      await enviarModeloDePrueba(lobos.codigo);
      await forjar(lobos);
      for (const fase of FASES_CERRADAS) {
        await ponerFase(fase);
        const respuesta = await pelear(lobos, { bot: "facil" });
        expect(respuesta.status, fase).toBe(403);
        expect((await respuesta.json()).mensaje).toContain("⛔");
      }
      const { count } = await db.from("sparring").select("*", { count: "exact", head: true });
      expect(count).toBe(0);
    });

    it("401: sin sesión", async () => {
      expect((await pelear(null, { bot: "facil" })).status).toBe(401);
    });
  });
});
