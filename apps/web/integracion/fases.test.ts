import { beforeEach, describe, expect, it } from "vitest";
import { DELETE as borrarEquipo } from "@/app/api/admin/equipos/[id]/route";
import { PUT as cambiarFase } from "@/app/api/admin/fase/route";
import { PUT as elegirActivo } from "@/app/api/equipo/modelo-activo/route";
import type { Fase } from "@/servidor/fases";
import { FORJA_POR_DEFECTO, modeloPorDefecto } from "@/servidor/por-defecto";
import {
  clienteSecreto,
  cookieDeAdmin,
  cookieDeEquipo,
  crearEquipoDePrueba,
  enviarModeloDePrueba,
  equiposListos,
  forjarDePrueba,
  modeloDePrueba,
  peticionWeb,
  ponerFase,
  vaciarBaseDeDatos,
} from "./ayudas";

describe("PUT /api/admin/fase", () => {
  const db = clienteSecreto();
  const admin = cookieDeAdmin();

  beforeEach(async () => {
    await vaciarBaseDeDatos();
  });

  /** `null` = sin sesión. */
  const pedir = (fase: unknown, cookie: string | null = admin) =>
    cambiarFase(
      peticionWeb("/api/admin/fase", { metodo: "PUT", cuerpo: { fase }, cookie: cookie ?? undefined }),
    );

  /** Cambia de fase y falla si no se puede. */
  const pasarA = async (fase: Fase) => {
    const respuesta = await pedir(fase);
    const cuerpo = await respuesta.json();
    expect(respuesta.status, cuerpo.mensaje).toBe(200);
    return cuerpo;
  };

  const estado = async () => {
    const { data } = await db.from("torneo_estado").select("fase, ronda, subronda").single();
    return data;
  };

  const congelados = async () => {
    const { data, error } = await db.from("gladiadores_congelados").select("*");
    if (error) throw new Error(error.message);
    return data;
  };

  const congeladoDe = async (equipoId: string) =>
    (await congelados()).find((fila) => fila.equipo_id === equipoId);

  const participantes = async (ronda: number) => {
    const { data } = await db
      .from("torneo_participantes")
      .select("equipo_id, orden")
      .eq("ronda", ronda)
      .order("orden");
    return (data ?? []).map((fila) => fila.equipo_id);
  };

  it("401: sin sesión de admin no se cambia de fase", async () => {
    const equipo = await crearEquipoDePrueba("Lobos");
    for (const cookie of [null, cookieDeEquipo(equipo.id)]) {
      const respuesta = await pedir("entrenamiento", cookie);
      expect(respuesta.status).toBe(401);
      expect(await respuesta.json()).toEqual({ mensaje: "🔒 Entra con la contraseña de admin." });
    }
    expect((await estado())?.fase).toBe("preparacion");
  });

  it("400: la fase no existe", async () => {
    for (const fase of ["vacaciones", "", undefined, 3]) {
      const respuesta = await pedir(fase);
      expect(respuesta.status).toBe(400);
      expect(await respuesta.json()).toEqual({ mensaje: "❌ Esa fase no existe." });
    }
    expect((await estado())?.fase).toBe("preparacion");
  });

  it("200: de preparación a entrenamiento, y vuelta atrás", async () => {
    expect(await pasarA("entrenamiento")).toEqual({
      fase: "entrenamiento",
      mensaje: "✅ Fase: «Entrenamiento».",
    });
    expect(await estado()).toEqual({ fase: "entrenamiento", ronda: null, subronda: null });

    expect(await pasarA("preparacion")).toEqual({ fase: "preparacion", mensaje: "✅ Fase: «Preparación»." });
    expect((await estado())?.fase).toBe("preparacion");
  });

  it("200: pedir la fase en la que ya está el taller no cambia nada", async () => {
    await ponerFase("entrenamiento");
    const respuesta = await pedir("entrenamiento");
    expect(respuesta.status).toBe(200);
    expect(await respuesta.json()).toEqual({
      fase: "entrenamiento",
      mensaje: "ℹ️ El taller ya está en «Entrenamiento».",
    });
  });

  it("409: no se pueden saltar fases", async () => {
    await crearEquipoDePrueba("Lobos");
    await crearEquipoDePrueba("Águilas");

    let respuesta = await pedir("mercado_cerrado");
    expect(respuesta.status).toBe(409);
    expect(await respuesta.json()).toEqual({
      mensaje: "❌ De «Preparación» no se puede pasar a «Mercado cerrado». Lo siguiente es «Entrenamiento».",
    });

    await ponerFase("entrenamiento");
    respuesta = await pedir("final");
    expect(respuesta.status).toBe(409);
    expect((await respuesta.json()).mensaje).toBe(
      "❌ De «Entrenamiento» no se puede pasar a «Final». Lo siguiente es «Mercado cerrado».",
    );
    expect((await estado())?.fase).toBe("entrenamiento");
  });

  describe("cerrar el mercado", () => {
    it("409: hacen falta al menos 2 equipos", async () => {
      await equiposListos(1);
      const respuesta = await pedir("mercado_cerrado");
      expect(respuesta.status).toBe(409);
      expect(await respuesta.json()).toEqual({
        mensaje: "❌ Hacen falta al menos 2 equipos para cerrar el mercado y jugar el torneo.",
      });
      expect((await estado())?.fase).toBe("entrenamiento");
      expect(await congelados()).toEqual([]);
    });

    it("200: congela una copia del gladiador de cada equipo, con su forja y su modelo activo", async () => {
      const [uno, dos] = await equiposListos(2);
      // El equipo 1 envía otro modelo, pero deja activo el primero.
      await enviarModeloDePrueba(uno!.codigo, { nombre: "el segundo" });
      // El equipo 2 envía otro y lo elige.
      const elegido = await enviarModeloDePrueba(dos!.codigo, {
        nombre: "el bueno",
        metricas: { acierto_test: 0.61 },
      });
      await elegirActivo(
        peticionWeb("/api/equipo/modelo-activo", {
          metodo: "PUT",
          cuerpo: { modeloId: elegido.id },
          cookie: cookieDeEquipo(dos!.id),
        }),
      );

      expect(await pasarA("mercado_cerrado")).toEqual({
        fase: "mercado_cerrado",
        gladiadores: 2,
        conModeloPorDefecto: [],
        conForjaPorDefecto: [],
        mensaje: "🔒 Mercado cerrado: 2 gladiadores listos para el torneo.",
      });
      expect(await estado()).toEqual({ fase: "mercado_cerrado", ronda: null, subronda: null });

      expect(await congeladoDe(uno!.id)).toMatchObject({
        nombre: "Gladiador 1",
        color_1: "#b91c1c",
        color_2: "#facc15",
        grito: "¡Por Roma!",
        arma: "espada",
        armadura: "ligera",
        puntos_fuerza: 2,
        puntos_velocidad: 3,
        puntos_defensa: 0,
        modelo_numero: 1,
        modelo_nombre: "contraataca",
        modelo_json: modeloDePrueba(),
        forja_por_defecto: false,
        modelo_por_defecto: false,
      });
      expect(await congeladoDe(dos!.id)).toMatchObject({
        nombre: "Gladiador 2",
        arma: "lanza",
        armadura: "media",
        modelo_id: elegido.id,
        modelo_numero: 2,
        modelo_nombre: "el bueno",
        modelo_json: modeloDePrueba({ nombre: "el bueno", metricas: { acierto_test: 0.61 } }),
      });
    });

    it("al equipo que no ha enviado ningún modelo se le asigna el modelo por defecto", async () => {
      const [conTodo] = await equiposListos(1);
      const sinModelo = await crearEquipoDePrueba("Sin modelo");
      await forjarDePrueba(sinModelo.id, { nombre: "Novato" });

      expect(await pasarA("mercado_cerrado")).toEqual({
        fase: "mercado_cerrado",
        gladiadores: 2,
        conModeloPorDefecto: ["Sin modelo"],
        conForjaPorDefecto: [],
        mensaje:
          "🔒 Mercado cerrado: 2 gladiadores listos para el torneo. " +
          "Sin modelo propio (juegan con el modelo de reserva): Sin modelo.",
      });

      expect(await congeladoDe(sinModelo.id)).toMatchObject({
        nombre: "Novato",
        arma: "hacha",
        modelo_id: null,
        modelo_numero: null,
        modelo_nombre: "Modelo de reserva",
        modelo_json: modeloPorDefecto(),
        modelo_por_defecto: true,
        forja_por_defecto: false,
      });
      expect(await congeladoDe(conTodo!.id)).toMatchObject({ modelo_por_defecto: false });
    });

    it("al equipo que no ha forjado se le asigna la forja por defecto, con el nombre del equipo", async () => {
      await equiposListos(1);
      const sinForja = await crearEquipoDePrueba("Los que llegaron tarde al taller de hoy");
      await enviarModeloDePrueba(sinForja.codigo);
      const sinNada = await crearEquipoDePrueba("Fantasmas");

      const cuerpo = await pasarA("mercado_cerrado");
      expect(cuerpo.gladiadores).toBe(3);
      expect(cuerpo.conModeloPorDefecto).toEqual(["Fantasmas"]);
      expect(cuerpo.conForjaPorDefecto).toEqual(["Los que llegaron tarde al taller de hoy", "Fantasmas"]);
      expect(cuerpo.mensaje).toBe(
        "🔒 Mercado cerrado: 3 gladiadores listos para el torneo. " +
          "Sin modelo propio (juegan con el modelo de reserva): Fantasmas. " +
          "Sin forjar (llevan el equipo por defecto): Los que llegaron tarde al taller de hoy y Fantasmas.",
      );

      expect(await congeladoDe(sinForja.id)).toMatchObject({
        // El nombre del gladiador admite 30 caracteres.
        nombre: "Los que llegaron tarde al tall",
        color_1: FORJA_POR_DEFECTO.color1,
        color_2: FORJA_POR_DEFECTO.color2,
        grito: "",
        arma: FORJA_POR_DEFECTO.arma,
        armadura: FORJA_POR_DEFECTO.armadura,
        puntos_fuerza: FORJA_POR_DEFECTO.puntos.fuerza,
        puntos_velocidad: FORJA_POR_DEFECTO.puntos.velocidad,
        puntos_defensa: FORJA_POR_DEFECTO.puntos.defensa,
        forja_por_defecto: true,
        modelo_por_defecto: false,
        modelo_nombre: "contraataca",
      });
      expect(await congeladoDe(sinNada.id)).toMatchObject({
        nombre: "Fantasmas",
        forja_por_defecto: true,
        modelo_por_defecto: true,
        modelo_json: modeloPorDefecto(),
      });
    });

    it("200: se puede reabrir el mercado, y al volver a cerrarlo se congela lo último", async () => {
      const [uno, dos] = await equiposListos(2);
      await pasarA("mercado_cerrado");
      expect(await congelados()).toHaveLength(2);

      expect(await pasarA("entrenamiento")).toEqual({
        fase: "entrenamiento",
        mensaje: "✅ Fase: «Entrenamiento». El mercado vuelve a estar abierto.",
      });
      expect(await congelados()).toEqual([]);

      await forjarDePrueba(uno!.id, { nombre: "Renacido", arma: "tridente" });
      await pasarA("mercado_cerrado");
      expect(await congeladoDe(uno!.id)).toMatchObject({ nombre: "Renacido", arma: "tridente" });
      expect(await congeladoDe(dos!.id)).toMatchObject({ nombre: "Gladiador 2" });
    });
  });

  describe("empezar el torneo", () => {
    it("200: con 4 equipos empieza por la ronda 1, con todos los gladiadores", async () => {
      const equipos = await equiposListos(4);
      await pasarA("mercado_cerrado");

      expect(await pasarA("ronda_1")).toEqual({
        fase: "ronda_1",
        mensaje: "✅ Fase: «Ronda 1». Juegan 4 gladiadores.",
      });
      expect(await estado()).toEqual({ fase: "ronda_1", ronda: 1, subronda: null });
      expect(await participantes(1)).toEqual(equipos.map((equipo) => equipo.id));
    });

    it("200: con 3 equipos se juega solo la final", async () => {
      const equipos = await equiposListos(3);
      await pasarA("mercado_cerrado");

      const respuesta = await pedir("ronda_1");
      expect(respuesta.status).toBe(409);
      expect((await respuesta.json()).mensaje).toBe(
        "❌ De «Mercado cerrado» no se puede pasar a «Ronda 1». Lo siguiente es «Final».",
      );

      expect(await pasarA("final")).toEqual({
        fase: "final",
        mensaje: "✅ Fase: «Final». Juegan 3 gladiadores.",
      });
      expect(await estado()).toEqual({ fase: "final", ronda: 3, subronda: null });
      expect(await participantes(3)).toEqual(equipos.map((equipo) => equipo.id));
      expect(await participantes(1)).toEqual([]);
    });

    it("409: si con el mercado cerrado se borran equipos y queda uno, no hay torneo", async () => {
      const [uno] = await equiposListos(2);
      await pasarA("mercado_cerrado");
      await borrarEquipo(
        peticionWeb(`/api/admin/equipos/${uno!.id}`, { metodo: "DELETE", cookie: admin }),
        { params: Promise.resolve({ id: uno!.id }) },
      );

      const respuesta = await pedir("final");
      expect(respuesta.status).toBe(409);
      expect((await respuesta.json()).mensaje).toBe(
        "❌ Hacen falta al menos 2 gladiadores para jugar el torneo. Vuelve al entrenamiento y crea más equipos.",
      );
      expect((await estado())?.fase).toBe("mercado_cerrado");
    });

    it("409: empezado el torneo no se puede volver atrás", async () => {
      await equiposListos(4);
      await pasarA("mercado_cerrado");
      await pasarA("ronda_1");

      for (const fase of ["mercado_cerrado", "entrenamiento", "preparacion"] as const) {
        const respuesta = await pedir(fase);
        expect(respuesta.status).toBe(409);
      }
      expect((await estado())?.fase).toBe("ronda_1");
    });
  });
});
