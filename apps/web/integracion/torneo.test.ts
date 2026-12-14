import {
  calendarioTriangular,
  decisorDeModelo,
  gladiadorDeBot,
  simularCombate,
  statsDe,
  type Gladiador,
  type ResultadoCombate,
} from "@coliseo/motor";
import { beforeEach, describe, expect, it } from "vitest";
import { PUT as cambiarFase } from "@/app/api/admin/fase/route";
import { POST as lanzarDesempate } from "@/app/api/admin/torneo/desempate/route";
import { GET as verTorneo } from "@/app/api/admin/torneo/route";
import { POST as lanzarSubronda } from "@/app/api/admin/torneo/subronda/route";
import { GET as verArena } from "@/app/api/arena/subronda/route";
import { PUT as repartirPuntosExtra } from "@/app/api/equipo/bonus/route";
import { GET as verTorneoDeEquipo } from "@/app/api/equipo/torneo/route";
import type { Fase } from "@/servidor/fases";
import {
  clienteSecreto,
  cookieDeAdmin,
  cookieDeEquipo,
  equiposListos,
  peticionWeb,
  ponerFase,
  vaciarBaseDeDatos,
} from "./ayudas";

const SIN_ADMIN = { mensaje: "🔒 Entra con la contraseña de admin." };

describe("API del torneo", () => {
  const db = clienteSecreto();
  const admin = cookieDeAdmin();

  beforeEach(async () => {
    await vaciarBaseDeDatos();
  });

  // Peticiones -------------------------------------------------------------------------------

  /** En todas, `null` = sin sesión. */
  const pedirFase = (fase: Fase) =>
    cambiarFase(peticionWeb("/api/admin/fase", { metodo: "PUT", cuerpo: { fase }, cookie: admin }));

  const pasarA = async (fase: Fase) => {
    const respuesta = await pedirFase(fase);
    const cuerpo = await respuesta.json();
    expect(respuesta.status, cuerpo.mensaje).toBe(200);
    return cuerpo;
  };

  const torneo = async () =>
    (await verTorneo(peticionWeb("/api/admin/torneo", { cookie: admin }))).json();

  /** Lanza la subronda que se le dice: el panel manda el número que pone en el botón. */
  const lanzarLa = (subronda: unknown, cookie: string | null = admin) =>
    lanzarSubronda(
      peticionWeb("/api/admin/torneo/subronda", {
        metodo: "POST",
        cuerpo: { subronda },
        cookie: cookie ?? undefined,
      }),
    );

  /** Lanza la subronda que toca: una más de las que el estado del torneo da por jugadas. */
  const lanzar = async (cookie: string | null = admin) =>
    lanzarLa(((await torneo()).ronda?.subrondasJugadas ?? 0) + 1, cookie);

  /** Lanza la tanda de desempate que se le dice. */
  const desempatarLa = (tanda: unknown, cookie: string | null = admin) =>
    lanzarDesempate(
      peticionWeb("/api/admin/torneo/desempate", {
        metodo: "POST",
        cuerpo: { tanda },
        cookie: cookie ?? undefined,
      }),
    );

  /** Lanza la tanda de desempate que toca. */
  const desempatar = async (cookie: string | null = admin) =>
    desempatarLa(((await torneo()).ronda?.tandasDeDesempate ?? 0) + 1, cookie);

  const arena = async () =>
    (await verArena(peticionWeb("/api/arena/subronda", { cookie: admin }))).json();

  const repartir = (equipoId: string | null, puntos: unknown) =>
    repartirPuntosExtra(
      peticionWeb("/api/equipo/bonus", {
        metodo: "PUT",
        cuerpo: { puntos },
        cookie: equipoId ? cookieDeEquipo(equipoId) : undefined,
      }),
    );

  // Base de datos ----------------------------------------------------------------------------

  const estado = async () =>
    (await db.from("torneo_estado").select("fase, ronda, subronda").single()).data;

  const combatesDe = async (ronda: number) => {
    const { data, error } = await db
      .from("torneo_combates")
      .select("*")
      .eq("ronda", ronda)
      .order("es_desempate")
      .order("subronda")
      .order("orden");
    if (error) throw new Error(error.message);
    return data;
  };

  const participantes = async (ronda: number) => {
    const { data } = await db
      .from("torneo_participantes")
      .select("equipo_id")
      .eq("ronda", ronda)
      .order("orden");
    return (data ?? []).map((fila) => fila.equipo_id as string);
  };

  const puntosExtraDe = async (fase: string) => {
    const { data } = await db
      .from("torneo_bonus")
      .select("equipo_id, fuerza, velocidad, defensa, automatico")
      .eq("fase", fase);
    return new Map((data ?? []).map(({ equipo_id, ...resto }) => [equipo_id as string, resto]));
  };

  /** Apunta combates ya decididos, sin simularlos: para preparar una clasificación concreta. */
  async function apuntar(
    ronda: number,
    subronda: number,
    combates: Array<[a: string, b: string | null, resultado: ResultadoCombate]>,
    esDesempate = false,
  ): Promise<void> {
    const { error } = await db.from("torneo_combates").insert(
      combates.map(([a, b, resultado], i) => ({
        ronda,
        es_desempate: esDesempate,
        subronda,
        orden: i + 1,
        equipo_a: a,
        equipo_b: b,
        semilla: 1,
        vida_inicial: 200,
        resultado,
        vida_a: resultado === "b" ? 0 : 50,
        vida_b: resultado === "a" ? 0 : 50,
        turnos: 40,
        registro: { vidaInicial: { a: 200, b: 200 }, turnos: [], resultado, motivo: "limite" },
      })),
    );
    if (error) throw new Error(error.message);
  }

  /** Una ronda 1 o 2 completa en la que cada equipo gana al león las veces que se diga (y pierde el resto). */
  async function rondaDecidida(ronda: 1 | 2, ids: readonly string[], victorias: readonly number[]) {
    const subrondas = ronda === 1 ? 5 : 3;
    for (let subronda = 1; subronda <= subrondas; subronda++) {
      await apuntar(
        ronda,
        subronda,
        ids.map((id, i) => [id, null, subronda <= (victorias[i] ?? 0) ? "a" : "b"]),
      );
    }
  }

  /** Equipos listos y el torneo empezado en su primera ronda. */
  async function torneoEmpezado(cuantos: number) {
    const equipos = await equiposListos(cuantos);
    await pasarA("mercado_cerrado");
    await pasarA(cuantos <= 3 ? "final" : "ronda_1");
    return equipos.map((equipo) => equipo.id);
  }

  /** Repite un combate guardado a partir de lo que hay en la base de datos. */
  async function repetir(combate: Record<string, unknown>) {
    const congelados = (await db.from("gladiadores_congelados").select("*")).data ?? [];
    const extras = (await db.from("torneo_bonus").select("*")).data ?? [];
    const ronda = combate.ronda as number;

    const gladiador = (equipoId: string): Gladiador => {
      const fila = congelados.find((uno) => uno.equipo_id === equipoId);
      const puntos = {
        fuerza: fila.puntos_fuerza,
        velocidad: fila.puntos_velocidad,
        defensa: fila.puntos_defensa,
      };
      for (const extra of extras) {
        const yaGanados = extra.fase === "bonus_1" ? ronda >= 2 : ronda >= 3;
        if (extra.equipo_id === equipoId && yaGanados) {
          puntos.fuerza += extra.fuerza;
          puntos.velocidad += extra.velocidad;
          puntos.defensa += extra.defensa;
        }
      }
      return {
        id: equipoId,
        nombre: fila.nombre,
        arma: fila.arma,
        armadura: fila.armadura,
        puntos,
        decisor: decisorDeModelo(fila.modelo_json),
      };
    };

    const a = gladiador(combate.equipo_a as string);
    const b = combate.equipo_b ? gladiador(combate.equipo_b as string) : gladiadorDeBot("leon");
    return simularCombate(a, b, {
      semilla: combate.semilla as number,
      vidaInicial: combate.vida_inicial as number,
    });
  }

  // Tests ------------------------------------------------------------------------------------

  it("401: sin sesión de admin no se lanza ni se ve nada del torneo", async () => {
    const [uno] = await torneoEmpezado(4);
    const rutas: Array<[string, (cookie: string | null) => Promise<Response>]> = [
      ["subronda", lanzar],
      ["desempate", desempatar],
      ["torneo", (cookie) => verTorneo(peticionWeb("/api/admin/torneo", { cookie: cookie ?? undefined }))],
      ["arena", (cookie) => verArena(peticionWeb("/api/arena/subronda", { cookie: cookie ?? undefined }))],
    ];
    for (const [nombre, llamar] of rutas) {
      for (const cookie of [null, cookieDeEquipo(uno ?? "")]) {
        const respuesta = await llamar(cookie);
        expect(respuesta.status, nombre).toBe(401);
        expect(await respuesta.json()).toEqual(SIN_ADMIN);
      }
    }
    expect(await combatesDe(1)).toEqual([]);
  });

  describe("POST /api/admin/torneo/subronda", () => {
    it("409: fuera de una ronda no se juegan combates", async () => {
      await equiposListos(4);
      await pasarA("mercado_cerrado");
      const respuesta = await lanzar();
      expect(respuesta.status).toBe(409);
      expect(await respuesta.json()).toEqual({
        mensaje: "❌ Ahora no se juegan combates: el taller está en «Mercado cerrado».",
      });
    });

    it("201: sortea las parejas, simula todos los combates y los guarda", async () => {
      const ids = await torneoEmpezado(4);

      const respuesta = await lanzar();
      expect(respuesta.status).toBe(201);
      expect(await respuesta.json()).toEqual({
        ronda: 1,
        subronda: 1,
        totalSubrondas: 5,
        combates: 2,
        mensaje: "⚔️ Ronda 1, subronda 1 de 5: 2 combates jugados.",
      });
      expect(await estado()).toEqual({ fase: "ronda_1", ronda: 1, subronda: 1 });

      const combates = await combatesDe(1);
      expect(combates).toHaveLength(2);
      // Cada gladiador lucha una vez.
      expect(combates.flatMap((combate) => [combate.equipo_a, combate.equipo_b]).sort()).toEqual(
        [...ids].sort(),
      );
      combates.forEach((combate, i) => {
        expect(combate).toMatchObject({ ronda: 1, es_desempate: false, subronda: 1, orden: i + 1, vida_inicial: 200 });
        const { registro } = combate;
        const ultimo = registro.turnos.at(-1);
        expect(registro.vidaInicial).toEqual({ a: 200, b: 200 });
        expect(combate.resultado).toBe(registro.resultado);
        expect(combate.turnos).toBe(registro.turnos.length);
        expect(combate.vida_a).toBe(ultimo.a.vida);
        expect(combate.vida_b).toBe(ultimo.b.vida);
      });
    });

    it("con un número impar de gladiadores, al que sobra le toca el león", async () => {
      const ids = await torneoEmpezado(5);
      expect((await lanzar()).status).toBe(201);

      const combates = await combatesDe(1);
      expect(combates).toHaveLength(3);
      const contraElLeon = combates.filter((combate) => combate.equipo_b === null);
      expect(contraElLeon).toHaveLength(1);
      // El león tiene 1,5 veces la vida de un gladiador.
      expect(contraElLeon[0]?.registro.vidaInicial).toEqual({ a: 200, b: 300 });
      const luchan = combates.flatMap((combate) => [combate.equipo_a, combate.equipo_b]).filter(Boolean);
      expect(luchan.sort()).toEqual([...ids].sort());
    });

    it("en una ronda, el león no repite: con 5 gladiadores y 5 subrondas, le toca una vez a cada uno", async () => {
      const ids = await torneoEmpezado(5);
      for (let subronda = 1; subronda <= 5; subronda++) {
        expect((await lanzarLa(subronda)).status).toBe(201);
      }
      const contraElLeon = (await combatesDe(1)).filter((combate) => combate.equipo_b === null);
      expect(contraElLeon.map((combate) => combate.subronda)).toEqual([1, 2, 3, 4, 5]);
      expect(contraElLeon.map((combate) => combate.equipo_a).sort()).toEqual([...ids].sort());
    });

    it("los combates se pueden repetir idénticos con la semilla y los gladiadores congelados", async () => {
      await torneoEmpezado(5);
      await lanzar();
      await lanzar();
      const combates = await combatesDe(1);
      expect(combates).toHaveLength(6);
      for (const combate of combates) {
        expect(await repetir(combate)).toEqual(combate.registro);
      }
      // Cada combate lleva su propia semilla.
      expect(new Set(combates.map((combate) => combate.semilla)).size).toBe(6);
    });

    it("409: una ronda no tiene más subrondas de las suyas", async () => {
      await torneoEmpezado(4);
      for (let subronda = 1; subronda <= 5; subronda++) {
        const respuesta = await lanzar();
        expect(respuesta.status).toBe(201);
        expect((await respuesta.json()).subronda).toBe(subronda);
      }
      expect(await estado()).toEqual({ fase: "ronda_1", ronda: 1, subronda: 5 });

      const respuesta = await lanzar();
      expect(respuesta.status).toBe(409);
      expect((await respuesta.json()).mensaje).toMatch(/^❌ La ronda 1 ya ha jugado sus 5 subrondas\./);
      expect(await combatesDe(1)).toHaveLength(10);
    });

    it("400: hay que decir qué subronda se lanza", async () => {
      await torneoEmpezado(4);
      for (const subronda of [undefined, null, 0, -1, 1.5, "1"]) {
        const respuesta = await lanzarLa(subronda);
        expect(respuesta.status, String(subronda)).toBe(400);
        expect(await respuesta.json()).toEqual({
          mensaje: "❌ Indica qué subronda quieres lanzar (subronda: 1, 2, 3…).",
        });
      }
      expect(await combatesDe(1)).toEqual([]);
    });

    it("si llegan dos peticiones a la vez (doble clic), la subronda se juega una sola vez", async () => {
      await torneoEmpezado(4);
      const respuestas = await Promise.all([lanzarLa(1), lanzarLa(1)]);
      expect(respuestas.map((respuesta) => respuesta.status).sort()).toEqual([201, 409]);
      const repetida = respuestas.find((respuesta) => respuesta.status === 409);
      expect(await repetida?.json()).toEqual({ mensaje: "❌ Esa subronda ya se ha jugado." });

      const combates = await combatesDe(1);
      expect(combates).toHaveLength(2);
      expect(combates.every((combate) => combate.subronda === 1)).toBe(true);
    });

    it("si el segundo clic llega cuando el primero ya ha acabado, tampoco se juega la subronda siguiente", async () => {
      await torneoEmpezado(4);
      expect((await lanzarLa(1)).status).toBe(201);

      const repetida = await lanzarLa(1);
      expect(repetida.status).toBe(409);
      expect(await repetida.json()).toEqual({ mensaje: "❌ Esa subronda ya se ha jugado." });
      const combates = await combatesDe(1);
      expect(combates).toHaveLength(2);
      expect(combates.every((combate) => combate.subronda === 1)).toBe(true);

      // La siguiente se lanza pidiéndola por su número.
      const siguiente = await lanzarLa(2);
      expect(siguiente.status).toBe(201);
      expect((await siguiente.json()).subronda).toBe(2);
    });

    it("409: no se puede saltar una subronda", async () => {
      await torneoEmpezado(4);
      const respuesta = await lanzarLa(2);
      expect(respuesta.status).toBe(409);
      expect(await respuesta.json()).toEqual({
        mensaje: "❌ Todavía no toca la subronda 2: la siguiente es la 1.",
      });
      expect(await combatesDe(1)).toEqual([]);
    });

    it("en la final con 3 gladiadores: un combate por subronda, todos contra todos y sin león", async () => {
      const ids = await torneoEmpezado(3);
      for (let subronda = 1; subronda <= 3; subronda++) {
        const respuesta = await lanzar();
        expect(respuesta.status).toBe(201);
        expect(await respuesta.json()).toMatchObject({
          ronda: 3,
          subronda,
          totalSubrondas: 3,
          combates: 1,
          mensaje: `⚔️ Final, subronda ${subronda} de 3: 1 combate jugado.`,
        });
      }
      const combates = await combatesDe(3);
      expect(combates.map((combate) => ({ a: combate.equipo_a, b: combate.equipo_b }))).toEqual(
        calendarioTriangular(ids).flat(),
      );
      expect((await lanzar()).status).toBe(409);
    });
  });

  describe("pasar de ronda", () => {
    it("409: no se pasa de ronda con subrondas por jugar", async () => {
      await torneoEmpezado(4);
      await lanzar();
      const respuesta = await pedirFase("bonus_1");
      expect(respuesta.status).toBe(409);
      expect(await respuesta.json()).toEqual({
        mensaje: "❌ Todavía quedan subrondas por jugar en «Ronda 1»: van 1 de 5.",
      });
      expect((await estado())?.fase).toBe("ronda_1");
    });

    it("200: con 5 equipos, de la ronda 1 pasan a la final los 3 con más puntos", async () => {
      const ids = await torneoEmpezado(5);
      await rondaDecidida(1, ids, [1, 5, 0, 3, 4]);

      expect(await pasarA("bonus_1")).toEqual({
        fase: "bonus_1",
        clasificados: [ids[1], ids[4], ids[3]],
        mensaje:
          "✅ Fase: «Puntos extra (1)». Se clasifican 3 gladiadores: Gladiador 2, Gladiador 5 y Gladiador 4.",
      });
      expect(await estado()).toEqual({ fase: "bonus_1", ronda: null, subronda: null });
      // Entran en la final en el orden en que han quedado.
      expect(await participantes(3)).toEqual([ids[1], ids[4], ids[3]]);
      expect(await participantes(2)).toEqual([]);
    });

    it("200: con 7 equipos, de la ronda 1 pasan 4 a la ronda 2 y de ahí 3 a la final", async () => {
      const ids = await torneoEmpezado(7);
      await rondaDecidida(1, ids, [5, 5, 4, 3, 2, 1, 0]);
      const aBonus1 = await pasarA("bonus_1");
      expect(aBonus1.clasificados).toEqual(ids.slice(0, 4));
      expect(await participantes(2)).toEqual(ids.slice(0, 4));

      expect(await pasarA("ronda_2")).toMatchObject({ fase: "ronda_2" });
      expect(await estado()).toEqual({ fase: "ronda_2", ronda: 2, subronda: null });
      // La ronda 2 con 4 gladiadores: 2 combates y sin león.
      expect(await (await lanzar()).json()).toMatchObject({ ronda: 2, subronda: 1, totalSubrondas: 3, combates: 2 });
      await db.from("torneo_combates").delete().eq("ronda", 2);

      await rondaDecidida(2, ids.slice(0, 4), [0, 3, 2, 1]);
      const aBonus2 = await pasarA("bonus_2");
      expect(aBonus2.clasificados).toEqual([ids[1], ids[2], ids[3]]);
      expect(await participantes(3)).toEqual([ids[1], ids[2], ids[3]]);
      expect(await pasarA("final")).toMatchObject({ fase: "final" });
      expect(await estado()).toEqual({ fase: "final", ronda: 3, subronda: null });
    });
  });

  describe("POST /api/admin/torneo/desempate", () => {
    it("409: fuera de una ronda, o con la ronda a medias, no hay desempates", async () => {
      await equiposListos(4);
      await pasarA("mercado_cerrado");
      let respuesta = await desempatar();
      expect(respuesta.status).toBe(409);
      expect((await respuesta.json()).mensaje).toBe(
        "❌ Ahora no se juegan combates: el taller está en «Mercado cerrado».",
      );

      await pasarA("ronda_1");
      await lanzar();
      respuesta = await desempatar();
      expect(respuesta.status).toBe(409);
      expect((await respuesta.json()).mensaje).toBe(
        "❌ Todavía quedan subrondas por jugar en «Ronda 1»: van 1 de 5.",
      );
    });

    it("409: si el empate no decide quién pasa, no hace falta desempate", async () => {
      const ids = await torneoEmpezado(4);
      // Pasan 3: el empate entre los dos primeros no cambia nada.
      await rondaDecidida(1, ids, [4, 4, 2, 1]);
      const respuesta = await desempatar();
      expect(respuesta.status).toBe(409);
      expect(await respuesta.json()).toEqual({ mensaje: "❌ No hay ningún empate que resolver." });
      expect((await pasarA("bonus_1")).clasificados).toEqual(ids.slice(0, 3));
    });

    it("201: un empate en el corte se resuelve con combates a media vida entre los empatados", async () => {
      const ids = await torneoEmpezado(4);
      const [a, b, c, d] = ids;
      await rondaDecidida(1, ids, [5, 3, 1, 1]);

      // Mientras haya empate no se puede pasar de fase ni jugar más subrondas.
      const bloqueo = await pedirFase("bonus_1");
      expect(bloqueo.status).toBe(409);
      expect(await bloqueo.json()).toEqual({
        mensaje: "❌ Hay un empate por resolver antes de seguir: lanza el desempate.",
      });
      expect((await (await lanzar()).json()).mensaje).toBe(
        "❌ La ronda 1 ya ha jugado sus 5 subrondas. Hay un empate por resolver: lanza el desempate.",
      );

      // Como mucho se juegan 3 tandas: después decide la vida o un sorteo.
      let tandas = 0;
      for (let pendientes = (await torneo()).ronda.desempatesPendientes; pendientes.length > 0; ) {
        expect(pendientes).toEqual([[c, d]]);
        const respuesta = await desempatar();
        expect(respuesta.status).toBe(201);
        tandas++;
        expect(await respuesta.json()).toMatchObject({ ronda: 1, tanda: tandas, combates: 1 });
        pendientes = (await torneo()).ronda.desempatesPendientes;
      }
      expect(tandas).toBeGreaterThanOrEqual(1);
      expect(tandas).toBeLessThanOrEqual(3);

      const desempates = (await combatesDe(1)).filter((combate) => combate.es_desempate);
      expect(desempates).toHaveLength(tandas);
      desempates.forEach((combate, i) => {
        expect(combate).toMatchObject({ subronda: i + 1, orden: 1, equipo_a: c, equipo_b: d, vida_inicial: 100 });
        expect(combate.registro.vidaInicial).toEqual({ a: 100, b: 100 });
      });
      for (const combate of desempates) {
        expect(await repetir(combate)).toEqual(combate.registro);
      }

      // Ya no queda nada que desempatar, y pasan los dos primeros y el que ha ganado el desempate.
      expect((await desempatar()).status).toBe(409);
      const { clasificados } = await pasarA("bonus_1");
      expect(clasificados.slice(0, 2)).toEqual([a, b]);
      expect([c, d]).toContain(clasificados[2]);
      const ultimo = desempates.at(-1);
      if (ultimo?.resultado !== "empate") {
        expect(clasificados[2]).toBe(ultimo?.resultado === "a" ? c : d);
      }
    });

    it("400: hay que decir qué tanda de desempate se lanza", async () => {
      const ids = await torneoEmpezado(4);
      await rondaDecidida(1, ids, [5, 3, 1, 1]);
      for (const tanda of [undefined, null, 0, -1, 1.5, "1"]) {
        const respuesta = await desempatarLa(tanda);
        expect(respuesta.status, String(tanda)).toBe(400);
        expect(await respuesta.json()).toEqual({
          mensaje: "❌ Indica qué tanda de desempate quieres lanzar (tanda: 1, 2, 3…).",
        });
      }
      expect((await combatesDe(1)).filter((combate) => combate.es_desempate)).toEqual([]);
    });

    it("un doble clic no juega dos tandas, aunque el segundo llegue cuando el primero ya ha acabado", async () => {
      const ids = await torneoEmpezado(4);
      const [, , c, d] = ids as [string, string, string, string];
      await rondaDecidida(1, ids, [5, 3, 1, 1]);
      // La primera tanda ya se ha jugado y ha acabado en empate: sigue habiendo empate.
      await apuntar(1, 1, [[c, d, "empate"]], true);
      expect((await torneo()).ronda.desempatesPendientes).toHaveLength(1);
      const desempates = async () => (await combatesDe(1)).filter((combate) => combate.es_desempate);

      const repetida = await desempatarLa(1);
      expect(repetida.status).toBe(409);
      expect(await repetida.json()).toEqual({ mensaje: "❌ Ese desempate ya se ha jugado." });
      expect(await desempates()).toHaveLength(1);

      const saltada = await desempatarLa(3);
      expect(saltada.status).toBe(409);
      expect(await saltada.json()).toEqual({
        mensaje: "❌ Todavía no toca la tanda 3 de desempate: la siguiente es la 2.",
      });
      expect(await desempates()).toHaveLength(1);

      // La siguiente se lanza pidiéndola por su número.
      const siguiente = await desempatarLa(2);
      expect(siguiente.status).toBe(201);
      expect(await siguiente.json()).toMatchObject({ ronda: 1, tanda: 2, combates: 1 });
      expect(await desempates()).toHaveLength(2);
    });

    it("201: si en la final empatan los tres, juegan un triangular de desempate", async () => {
      const ids = await torneoEmpezado(3);
      const [a, b, c] = ids as [string, string, string];
      await apuntar(3, 1, [[a, b, "a"]]);
      await apuntar(3, 2, [[b, c, "a"]]);
      await apuntar(3, 3, [[c, a, "a"]]);

      expect((await pedirFase("premios")).status).toBe(409);
      const respuesta = await desempatar();
      expect(respuesta.status).toBe(201);
      expect(await respuesta.json()).toMatchObject({ ronda: 3, tanda: 1, combates: 3 });

      const desempates = (await combatesDe(3)).filter((combate) => combate.es_desempate);
      expect(desempates.map((combate) => [combate.equipo_a, combate.equipo_b])).toEqual([
        [a, b],
        [a, c],
        [b, c],
      ]);
      expect(desempates.every((combate) => combate.vida_inicial === 100)).toBe(true);
    });
  });

  describe("PUT /api/equipo/bonus", () => {
    /** 5 equipos con la ronda 1 jugada: se clasifican los 3 primeros. */
    async function enPuntosExtra() {
      const ids = await torneoEmpezado(5);
      await rondaDecidida(1, ids, [5, 4, 3, 1, 0]);
      await pasarA("bonus_1");
      return ids as [string, string, string, string, string];
    }

    it("401: sin sesión de equipo", async () => {
      await enPuntosExtra();
      const respuesta = await repartir(null, { fuerza: 3, velocidad: 0, defensa: 0 });
      expect(respuesta.status).toBe(401);
      expect((await puntosExtraDe("bonus_1")).size).toBe(0);
    });

    it("403: solo se reparten en la fase de puntos extra", async () => {
      const [uno] = await enPuntosExtra();
      for (const fase of ["ronda_1", "final", "premios", "entrenamiento"] as const) {
        await ponerFase(fase);
        const respuesta = await repartir(uno, { fuerza: 3, velocidad: 0, defensa: 0 });
        expect(respuesta.status, fase).toBe(403);
      }
      expect((await puntosExtraDe("bonus_1")).size).toBe(0);
    });

    it("403: el equipo que no se ha clasificado no tiene puntos que repartir", async () => {
      const ids = await enPuntosExtra();
      const respuesta = await repartir(ids[3], { fuerza: 3, velocidad: 0, defensa: 0 });
      expect(respuesta.status).toBe(403);
      expect(await respuesta.json()).toEqual({
        mensaje: "⛔ Tu gladiador no se ha clasificado: no tiene puntos extra que repartir.",
      });
      expect((await puntosExtraDe("bonus_1")).size).toBe(0);
    });

    it("400: hay que repartir exactamente los 3 puntos", async () => {
      const [uno] = await enPuntosExtra();
      const casos: Array<[unknown, string]> = [
        [{ fuerza: 1, velocidad: 1, defensa: 0 }, "❌ Tienes que repartir exactamente 3 puntos (has repartido 2)."],
        [{ fuerza: 4, velocidad: 0, defensa: 0 }, "❌ Tienes que repartir exactamente 3 puntos (has repartido 4)."],
        [
          { fuerza: 4, velocidad: -1, defensa: 0 },
          "❌ Los puntos de Fuerza, Velocidad y Defensa tienen que ser números enteros, de 0 en adelante.",
        ],
        [undefined, "❌ Los puntos de Fuerza, Velocidad y Defensa tienen que ser números enteros, de 0 en adelante."],
      ];
      for (const [puntos, mensaje] of casos) {
        const respuesta = await repartir(uno, puntos);
        expect(respuesta.status).toBe(400);
        expect(await respuesta.json()).toEqual({ mensaje });
      }
      expect((await puntosExtraDe("bonus_1")).size).toBe(0);
    });

    it("200: guarda el reparto, y se puede cambiar mientras dure la fase", async () => {
      const [uno, dos] = await enPuntosExtra();

      const respuesta = await repartir(uno, { fuerza: 2, velocidad: 1, defensa: 0 });
      expect(respuesta.status).toBe(200);
      expect(await respuesta.json()).toEqual({
        puntosExtra: { fuerza: 2, velocidad: 1, defensa: 0 },
        mensaje:
          "✅ Puntos extra guardados: +2 Fuerza, +1 Velocidad, +0 Defensa. Puedes cambiarlos hasta que empiece la siguiente ronda.",
      });

      expect((await repartir(uno, { fuerza: 0, velocidad: 0, defensa: 3 })).status).toBe(200);
      const guardados = await puntosExtraDe("bonus_1");
      expect(guardados.size).toBe(1);
      expect(guardados.get(uno)).toEqual({ fuerza: 0, velocidad: 0, defensa: 3, automatico: false });
      expect(guardados.has(dos)).toBe(false);
    });

    it("al empezar la ronda siguiente, a quien no ha repartido se le reparten solos", async () => {
      const [uno, dos, tres] = await enPuntosExtra();
      await repartir(uno, { fuerza: 3, velocidad: 0, defensa: 0 });

      expect(await pasarA("final")).toEqual({
        fase: "final",
        mensaje:
          "✅ Fase: «Final». Juegan 3 gladiadores. " +
          "Puntos extra repartidos automáticamente (no los habían repartido): Gladiador 2 y Gladiador 3.",
      });

      const guardados = await puntosExtraDe("bonus_1");
      expect(guardados.size).toBe(3);
      expect(guardados.get(uno)).toEqual({ fuerza: 3, velocidad: 0, defensa: 0, automatico: false });
      expect(guardados.get(dos)).toEqual({ fuerza: 1, velocidad: 1, defensa: 1, automatico: true });
      expect(guardados.get(tres)).toEqual({ fuerza: 1, velocidad: 1, defensa: 1, automatico: true });

      // Ya en la final, no se pueden cambiar.
      expect((await repartir(uno, { fuerza: 0, velocidad: 3, defensa: 0 })).status).toBe(403);
    });

    it("los puntos extra cuentan en los combates de la ronda siguiente", async () => {
      const [uno] = await enPuntosExtra();
      await repartir(uno, { fuerza: 0, velocidad: 0, defensa: 3 });
      await pasarA("final");

      // El gladiador 1 lleva espada y armadura ligera, con 2/3/0 en la forja.
      const ficha = (await torneo()).gladiadores.find((otro: { equipoId: string }) => otro.equipoId === uno);
      expect(ficha.puntos).toEqual({ fuerza: 2, velocidad: 3, defensa: 3 });
      expect(ficha.stats).toEqual(statsDe("espada", "ligera", { fuerza: 2, velocidad: 3, defensa: 3 }));

      await lanzar();
      await lanzar();
      await lanzar();
      const combates = await combatesDe(3);
      expect(combates).toHaveLength(3);
      for (const combate of combates) {
        expect(await repetir(combate)).toEqual(combate.registro);
      }
    });
  });

  describe("GET /api/admin/torneo y GET /api/arena/subronda", () => {
    it("antes del torneo: sin plan, sin gladiadores y con la fase siguiente como paso", async () => {
      expect(await torneo()).toEqual({
        fase: "preparacion",
        nombreFase: "Preparación",
        plan: [],
        gladiadores: [],
        ronda: null,
        puntosExtra: null,
        ranking: null,
        siguiente: { accion: "fase", fase: "entrenamiento" },
        mensaje: "⏳ Preparación: todavía no ha empezado el entrenamiento.",
      });
    });

    it("con el mercado cerrado: el plan del torneo y los gladiadores congelados", async () => {
      const equipos = await equiposListos(5);
      await pasarA("mercado_cerrado");

      const cuerpo = await torneo();
      expect(cuerpo).toMatchObject({
        fase: "mercado_cerrado",
        plan: [
          { ronda: 1, participantes: 5, subrondas: 5, puntosLibres: 5, conLeon: true },
          { ronda: 3, participantes: 3, subrondas: 3, puntosLibres: 8, conLeon: false },
        ],
        ronda: null,
        siguiente: { accion: "fase", fase: "ronda_1" },
        mensaje: "🔒 Mercado cerrado: 5 gladiadores listos para el torneo.",
      });
      expect(cuerpo.gladiadores).toHaveLength(5);
      expect(cuerpo.gladiadores[0]).toEqual({
        equipoId: equipos[0]?.id,
        equipo: "Equipo 1",
        nombre: "Gladiador 1",
        color1: "#b91c1c",
        color2: "#facc15",
        grito: "¡Por Roma!",
        arma: "espada",
        armadura: "ligera",
        puntos: { fuerza: 2, velocidad: 3, defensa: 0 },
        stats: statsDe("espada", "ligera", { fuerza: 2, velocidad: 3, defensa: 0 }),
        modelo: { numero: 1, nombre: "contraataca" },
        forjaPorDefecto: false,
        modeloPorDefecto: false,
      });
      // El JSON de los modelos no sale de aquí.
      expect(JSON.stringify(cuerpo)).not.toContain("coliseo-modelo");
    });

    it("durante una ronda: clasificación, último sorteo y siguiente paso; los registros, solo en la arena", async () => {
      const ids = await torneoEmpezado(4);
      expect(await torneo()).toMatchObject({
        fase: "ronda_1",
        ronda: {
          ronda: 1,
          participantes: ids,
          totalSubrondas: 5,
          subrondasJugadas: 0,
          completa: false,
          plazas: 3,
          desempatesPendientes: [],
          tandasDeDesempate: 0,
          ultimo: null,
        },
        // El panel manda ese número al lanzar: así un doble clic no juega dos subrondas.
        siguiente: { accion: "subronda", subronda: 1 },
        mensaje: "⚔️ Ronda 1: todavía no se ha jugado ninguna subronda.",
      });

      await lanzar();
      await lanzar();
      const guardados = (await combatesDe(1)).filter((combate) => combate.subronda === 2);

      const panel = await torneo();
      expect(panel.siguiente).toEqual({ accion: "subronda", subronda: 3 });
      expect(panel.mensaje).toBe("⚔️ Ronda 1: subronda 2 de 5.");
      expect(panel.ronda.subrondasJugadas).toBe(2);
      expect(panel.ronda.clasificacion).toHaveLength(4);
      expect(panel.ronda.clasificacion[0]).toEqual({
        equipoId: expect.any(String),
        puntos: expect.any(Number),
        victorias: expect.any(Number),
        empates: expect.any(Number),
        derrotas: expect.any(Number),
        combates: 2,
      });
      const puntos = panel.ronda.clasificacion.map((fila: { puntos: number }) => fila.puntos);
      expect(puntos).toEqual([...puntos].sort((x, y) => y - x));
      expect(panel.ronda.ultimo).toEqual({
        esDesempate: false,
        subronda: 2,
        combates: guardados.map((combate) => ({
          id: combate.id,
          orden: combate.orden,
          a: combate.equipo_a,
          b: combate.equipo_b,
          resultado: combate.resultado,
          vidaA: combate.vida_a,
          vidaB: combate.vida_b,
          vidaInicial: 200,
          turnos: combate.turnos,
          semilla: combate.semilla,
        })),
      });

      // La arena recibe lo mismo y, además, el registro turno a turno para animarlo.
      const proyector = await arena();
      expect(proyector.ronda.ultimo.combates.map((combate: { registro: unknown }) => combate.registro)).toEqual(
        guardados.map((combate) => combate.registro),
      );
      const { ronda: rondaDeArena, ...restoDeArena } = proyector;
      const { ronda: rondaDePanel, ...restoDePanel } = panel;
      expect(restoDeArena).toEqual(restoDePanel);
      expect({ ...rondaDeArena, ultimo: null }).toEqual({ ...rondaDePanel, ultimo: null });
    });

    it("con la ronda acabada: desempate si hace falta y, si no, la fase siguiente", async () => {
      const ids = await torneoEmpezado(4);
      await rondaDecidida(1, ids, [5, 3, 1, 1]);
      expect(await torneo()).toMatchObject({
        ronda: { completa: true, desempatesPendientes: [[ids[2], ids[3]]] },
        siguiente: { accion: "desempate", tanda: 1 },
        mensaje: "⚔️ Ronda 1: hay un empate por resolver con un desempate.",
      });
      expect((await torneo()).siguiente).toEqual({ accion: "desempate", tanda: 1 });

      await apuntar(1, 1, [[ids[2] ?? "", ids[3] ?? "", "b"]], true);
      const cuerpo = await torneo();
      expect(cuerpo).toMatchObject({
        ronda: { completa: true, desempatesPendientes: [], tandasDeDesempate: 1 },
        siguiente: { accion: "fase", fase: "bonus_1" },
        mensaje: "⚔️ Ronda 1: ronda terminada.",
      });
      expect(cuerpo.ronda.clasificacion.map((fila: { equipoId: string }) => fila.equipoId)).toEqual([
        ids[0],
        ids[1],
        ids[3],
        ids[2],
      ]);
      expect(cuerpo.ronda.ultimo).toMatchObject({ esDesempate: true, subronda: 1 });
    });

    it("en la fase de puntos extra: quién se ha clasificado y qué ha repartido cada uno", async () => {
      const ids = await torneoEmpezado(5);
      await rondaDecidida(1, ids, [5, 4, 3, 1, 0]);
      await pasarA("bonus_1");
      await repartir(ids[1] ?? null, { fuerza: 0, velocidad: 3, defensa: 0 });

      expect(await torneo()).toMatchObject({
        fase: "bonus_1",
        // Se sigue viendo la ronda que se acaba de jugar.
        ronda: { ronda: 1, completa: true },
        puntosExtra: {
          porRepartir: 3,
          clasificados: ids.slice(0, 3),
          repartidos: [{ equipoId: ids[1], puntos: { fuerza: 0, velocidad: 3, defensa: 0 }, automatico: false }],
        },
        siguiente: { accion: "fase", fase: "final" },
        mensaje: "🎁 Puntos extra (1): los 3 clasificados reparten 3 puntos extra.",
      });
    });
  });

  describe("GET /api/equipo/torneo", () => {
    const verComo = (equipoId: string | null) =>
      verTorneoDeEquipo(
        peticionWeb("/api/equipo/torneo", { cookie: equipoId ? cookieDeEquipo(equipoId) : undefined }),
      );

    it("401: sin sesión de equipo (la de admin no vale)", async () => {
      await torneoEmpezado(4);
      expect((await verComo(null)).status).toBe(401);
      const comoAdmin = await verTorneoDeEquipo(peticionWeb("/api/equipo/torneo", { cookie: admin }));
      expect(comoAdmin.status).toBe(401);
    });

    it("200: el equipo ve el torneo, sin registros, y si le toca repartir puntos extra", async () => {
      const ids = await torneoEmpezado(5);
      await lanzar();
      const enRonda = await (await verComo(ids[0] ?? null)).json();
      expect(enRonda).toMatchObject({
        equipoId: ids[0],
        fase: "ronda_1",
        ronda: { ronda: 1, subrondasJugadas: 1 },
        misPuntosExtra: { clasificado: false, puedeRepartir: false, puntos: null },
      });
      expect(JSON.stringify(enRonda)).not.toContain("probabilidades");
      // Lo que tiene que hacer el admin no es cosa del equipo.
      expect(enRonda.siguiente).toBeUndefined();

      await db.from("torneo_combates").delete().eq("ronda", 1);
      await rondaDecidida(1, ids, [5, 4, 3, 1, 0]);
      await pasarA("bonus_1");
      await repartir(ids[0] ?? null, { fuerza: 1, velocidad: 2, defensa: 0 });

      expect(await (await verComo(ids[0] ?? null)).json()).toMatchObject({
        fase: "bonus_1",
        misPuntosExtra: { clasificado: true, puedeRepartir: true, puntos: { fuerza: 1, velocidad: 2, defensa: 0 } },
      });
      expect(await (await verComo(ids[1] ?? null)).json()).toMatchObject({
        misPuntosExtra: { clasificado: true, puedeRepartir: true, puntos: null },
      });
      expect(await (await verComo(ids[4] ?? null)).json()).toMatchObject({
        misPuntosExtra: { clasificado: false, puedeRepartir: false, puntos: null },
      });
    });
  });
});
