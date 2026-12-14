import { beforeEach, describe, expect, it } from "vitest";
import { PUT as cambiarFase } from "@/app/api/admin/fase/route";
import { POST as reiniciar } from "@/app/api/admin/reiniciar/route";
import { POST as lanzarSubronda } from "@/app/api/admin/torneo/subronda/route";
import { PUT as repartirPuntosExtra } from "@/app/api/equipo/bonus/route";
import { POST as luchar } from "@/app/api/equipo/sparring/route";
import { POST as entrar } from "@/app/api/sesion/route";
import type { Fase } from "@/servidor/fases";
import {
  clienteSecreto,
  cookieDeAdmin,
  cookieDeEquipo,
  equiposListos,
  peticionWeb,
  vaciarBaseDeDatos,
} from "./ayudas";

const TABLAS_DEL_TALLER = [
  "modelos",
  "forjas",
  "sparring",
  "gladiadores_congelados",
  "torneo_participantes",
  "torneo_bonus",
  "torneo_combates",
] as const;

describe("POST /api/admin/reiniciar", () => {
  const db = clienteSecreto();
  const admin = cookieDeAdmin();

  beforeEach(async () => {
    await vaciarBaseDeDatos();
  });

  /** `null` = sin sesión. */
  const pedir = (cuerpo: unknown, cookie: string | null = admin) =>
    reiniciar(
      peticionWeb("/api/admin/reiniciar", { metodo: "POST", cuerpo, cookie: cookie ?? undefined }),
    );

  const cuantas = async (tabla: string) => {
    const { count, error } = await db.from(tabla).select("*", { count: "exact", head: true });
    if (error) throw new Error(error.message);
    return count;
  };

  const estado = async () =>
    (await db.from("torneo_estado").select("fase, ronda, subronda").single()).data;

  const entrarCon = (codigo: string) =>
    entrar(peticionWeb("/api/sesion", { metodo: "POST", cuerpo: { codigo } }));

  /** Un taller a medias con datos en todas las tablas: 5 equipos, sparring, ronda 1 jugada y puntos extra. */
  async function tallerUsado() {
    const equipos = await equiposListos(5);
    const [uno] = equipos;
    await luchar(
      peticionWeb("/api/equipo/sparring", {
        metodo: "POST",
        cuerpo: { bot: "facil" },
        cookie: cookieDeEquipo(uno?.id ?? ""),
      }),
    );

    const pasarA = async (fase: Fase) => {
      const respuesta = await cambiarFase(
        peticionWeb("/api/admin/fase", { metodo: "PUT", cuerpo: { fase }, cookie: admin }),
      );
      expect(respuesta.status, (await respuesta.json()).mensaje).toBe(200);
    };
    await pasarA("mercado_cerrado");
    await pasarA("ronda_1");
    const lanzada = await lanzarSubronda(
      peticionWeb("/api/admin/torneo/subronda", { metodo: "POST", cuerpo: { subronda: 1 }, cookie: admin }),
    );
    expect(lanzada.status).toBe(201);

    // Para tener también puntos extra, se da por jugada la ronda y se reparte a mano.
    await db.from("torneo_bonus").insert({ equipo_id: uno?.id, fase: "bonus_1", fuerza: 3, velocidad: 0, defensa: 0 });

    for (const tabla of TABLAS_DEL_TALLER) {
      expect(await cuantas(tabla), tabla).toBeGreaterThan(0);
    }
    return equipos;
  }

  it("401: solo el admin puede reiniciar", async () => {
    const equipos = await tallerUsado();
    for (const cookie of [null, cookieDeEquipo(equipos[0]?.id ?? "")]) {
      const respuesta = await pedir({ conservarEquipos: false }, cookie);
      expect(respuesta.status).toBe(401);
      expect(await respuesta.json()).toEqual({ mensaje: "🔒 Entra con la contraseña de admin." });
    }
    expect(await cuantas("equipos")).toBe(5);
    expect(await cuantas("modelos")).toBe(5);
    expect((await estado())?.fase).toBe("ronda_1");
  });

  it("400: hay que decir si se conservan los equipos", async () => {
    await tallerUsado();
    for (const cuerpo of [{}, { conservarEquipos: "sí" }, { conservarEquipos: 1 }, undefined]) {
      const respuesta = await pedir(cuerpo);
      expect(respuesta.status).toBe(400);
      expect(await respuesta.json()).toEqual({
        mensaje: "❌ Indica si quieres conservar los equipos (conservarEquipos: true o false).",
      });
    }
    expect(await cuantas("modelos")).toBe(5);
    expect((await estado())?.fase).toBe("ronda_1");
  });

  it("200: conservando los equipos, borra todo lo demás y vuelve a la preparación", async () => {
    const equipos = await tallerUsado();

    const respuesta = await pedir({ conservarEquipos: true });
    expect(respuesta.status).toBe(200);
    expect(await respuesta.json()).toEqual({
      fase: "preparacion",
      equipos: 5,
      mensaje:
        "♻️ Taller reiniciado: se han borrado los modelos, las forjas, el sparring y el torneo. " +
        "Se conservan los 5 equipos y sus códigos.",
    });

    for (const tabla of TABLAS_DEL_TALLER) {
      expect(await cuantas(tabla), tabla).toBe(0);
    }
    expect(await estado()).toEqual({ fase: "preparacion", ronda: null, subronda: null });

    // Los equipos siguen ahí, sin modelo activo, y sus códigos siguen valiendo.
    const { data } = await db.from("equipos").select("nombre, modelo_activo_id").order("creado_en");
    expect(data).toEqual(
      equipos.map((equipo) => ({ nombre: equipo.nombre, modelo_activo_id: null })),
    );
    expect((await entrarCon(equipos[0]?.codigo ?? "")).status).toBe(200);
  });

  it("200: sin conservarlos, borra también los equipos y sus códigos dejan de valer", async () => {
    const equipos = await tallerUsado();

    const respuesta = await pedir({ conservarEquipos: false });
    expect(respuesta.status).toBe(200);
    expect(await respuesta.json()).toEqual({
      fase: "preparacion",
      equipos: 0,
      mensaje:
        "♻️ Taller reiniciado: se han borrado los modelos, las forjas, el sparring y el torneo. " +
        "También se han borrado los equipos.",
    });

    for (const tabla of [...TABLAS_DEL_TALLER, "equipos"]) {
      expect(await cuantas(tabla), tabla).toBe(0);
    }
    expect(await estado()).toEqual({ fase: "preparacion", ronda: null, subronda: null });
    expect((await entrarCon(equipos[0]?.codigo ?? "")).status).toBe(401);
  });

  it("200: solo el torneo, vuelve a mercado cerrado con los mismos gladiadores y se puede volver a jugar", async () => {
    const equipos = await tallerUsado();

    const respuesta = await pedir({ soloTorneo: true });
    expect(respuesta.status).toBe(200);
    expect(await respuesta.json()).toEqual({
      fase: "mercado_cerrado",
      gladiadores: 5,
      mensaje:
        "♻️ Torneo reiniciado: se han borrado los combates, la clasificación y los puntos extra. " +
        "Se conservan los 5 gladiadores, con sus modelos y sus forjas. " +
        "El mercado sigue cerrado: se puede volver a jugar.",
    });

    for (const tabla of ["torneo_combates", "torneo_participantes", "torneo_bonus"] as const) {
      expect(await cuantas(tabla), tabla).toBe(0);
    }
    for (const tabla of ["modelos", "forjas", "sparring", "gladiadores_congelados", "equipos"] as const) {
      expect(await cuantas(tabla), tabla).toBeGreaterThan(0);
    }
    expect(await estado()).toEqual({ fase: "mercado_cerrado", ronda: null, subronda: null });
    expect((await entrarCon(equipos[0]?.codigo ?? "")).status).toBe(200);

    const otraVez = await cambiarFase(
      peticionWeb("/api/admin/fase", { metodo: "PUT", cuerpo: { fase: "ronda_1" }, cookie: admin }),
    );
    expect(otraVez.status, (await otraVez.json()).mensaje).toBe(200);
    const lanzada = await lanzarSubronda(
      peticionWeb("/api/admin/torneo/subronda", { metodo: "POST", cuerpo: { subronda: 1 }, cookie: admin }),
    );
    expect(lanzada.status).toBe(201);
  });

  it("409: solo el torneo, si el mercado no se ha cerrado", async () => {
    await equiposListos(3);
    const respuesta = await pedir({ soloTorneo: true });
    expect(respuesta.status).toBe(409);
    expect(await respuesta.json()).toEqual({
      mensaje: "❌ Todavía no hay torneo que reiniciar: el mercado no se ha cerrado.",
    });
    expect((await estado())?.fase).not.toBe("mercado_cerrado");
  });

  it("400: soloTorneo tiene que ser true o false", async () => {
    await tallerUsado();
    const respuesta = await pedir({ soloTorneo: "sí" });
    expect(respuesta.status).toBe(400);
    expect(await respuesta.json()).toEqual({ mensaje: "❌ soloTorneo tiene que ser true o false." });
    expect((await estado())?.fase).toBe("ronda_1");
  });

  it("después de reiniciar, el taller se puede volver a jugar desde el principio", async () => {
    const equipos = await tallerUsado();
    await pedir({ conservarEquipos: true });

    // Quedaba la sesión abierta de un equipo: ya no puede repartir puntos ni hay nada congelado.
    const respuesta = await repartirPuntosExtra(
      peticionWeb("/api/equipo/bonus", {
        metodo: "PUT",
        cuerpo: { puntos: { fuerza: 3, velocidad: 0, defensa: 0 } },
        cookie: cookieDeEquipo(equipos[0]?.id ?? ""),
      }),
    );
    expect(respuesta.status).toBe(403);

    const aEntrenamiento = await cambiarFase(
      peticionWeb("/api/admin/fase", { metodo: "PUT", cuerpo: { fase: "entrenamiento" }, cookie: admin }),
    );
    expect(aEntrenamiento.status).toBe(200);
  });
});
