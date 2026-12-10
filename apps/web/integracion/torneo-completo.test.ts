import { beforeEach, describe, expect, it } from "vitest";
import { POST as crearEquipo } from "@/app/api/admin/equipos/route";
import { PUT as cambiarFase } from "@/app/api/admin/fase/route";
import { POST as lanzarDesempate } from "@/app/api/admin/torneo/desempate/route";
import { GET as verTorneo } from "@/app/api/admin/torneo/route";
import { POST as lanzarSubronda } from "@/app/api/admin/torneo/subronda/route";
import { GET as verArena } from "@/app/api/arena/subronda/route";
import { PUT as repartirPuntosExtra } from "@/app/api/equipo/bonus/route";
import { PUT as guardarForja } from "@/app/api/equipo/forja/route";
import { GET as verTorneoDeEquipo } from "@/app/api/equipo/torneo/route";
import { POST as entrar } from "@/app/api/sesion/route";
import { POST as enviarModelo } from "@/app/api/v1/modelos/route";
import type { Fase } from "@/servidor/fases";
import {
  clienteSecreto,
  cookieDeAdmin,
  FORJA_DE_PRUEBA,
  modeloDePrueba,
  peticionDeNotebook,
  peticionWeb,
  vaciarBaseDeDatos,
} from "./ayudas";

interface EquipoDelTorneo {
  id: string;
  nombre: string;
  /** Cookie de la sesión que abre con su código. */
  cookie: string;
}

const ARMAS = ["espada", "lanza", "hacha", "tridente"];
const ARMADURAS = ["ligera", "media", "pesada"];

describe("torneo completo por la API, de crear los equipos al podio", () => {
  const db = clienteSecreto();
  const admin = cookieDeAdmin();

  beforeEach(async () => {
    await vaciarBaseDeDatos();
  });

  const comoAdmin = (ruta: string, metodo = "GET", cuerpo?: unknown) =>
    peticionWeb(ruta, { metodo, cuerpo, cookie: admin });

  /** Llama a una ruta y comprueba que responde con ese código. */
  async function hecho(respuesta: Promise<Response> | Response, estado: number) {
    const recibida = await respuesta;
    const cuerpo = await recibida.json();
    expect(recibida.status, cuerpo.mensaje).toBe(estado);
    return cuerpo;
  }

  const torneo = () => hecho(verTorneo(comoAdmin("/api/admin/torneo")), 200);

  const pasarA = (fase: Fase) =>
    hecho(cambiarFase(comoAdmin("/api/admin/fase", "PUT", { fase })), 200);

  const filas = async (tabla: string) => {
    const { data, error } = await db.from(tabla).select("*");
    if (error) throw new Error(error.message);
    return data;
  };

  const participantes = async (ronda: number) =>
    (await filas("torneo_participantes"))
      .filter((fila) => fila.ronda === ronda)
      .sort((x, y) => x.orden - y.orden)
      .map((fila) => fila.equipo_id as string);

  /** Puntos de cada equipo en las subrondas de una ronda (los desempates no puntúan). */
  async function puntosEnRonda(ronda: number): Promise<Map<string, number>> {
    const puntos = new Map<string, number>((await participantes(ronda)).map((id) => [id, 0]));
    const sumar = (id: string | null, cuantos: number) => {
      if (id !== null) puntos.set(id, (puntos.get(id) ?? 0) + cuantos);
    };
    for (const combate of await filas("torneo_combates")) {
      if (combate.ronda !== ronda || combate.es_desempate) continue;
      sumar(combate.equipo_a, combate.resultado === "a" ? 3 : combate.resultado === "empate" ? 1 : 0);
      sumar(combate.equipo_b, combate.resultado === "b" ? 3 : combate.resultado === "empate" ? 1 : 0);
    }
    return puntos;
  }

  /** El código de cada equipo, que solo se ve al crearlo. */
  const codigos = new Map<string, string>();

  /**
   * El admin crea los equipos y abre el entrenamiento; cada equipo entra con su código,
   * envía un modelo desde el notebook y forja su gladiador. Los equipos de `sinModelo` y
   * `sinForja` (por posición) se quedan sin hacerlo.
   */
  async function prepararTaller(
    cuantos: number,
    opciones: { sinModelo?: number[]; sinForja?: number[] } = {},
  ): Promise<EquipoDelTorneo[]> {
    const equipos: EquipoDelTorneo[] = [];
    for (let i = 0; i < cuantos; i++) {
      const { equipo } = await hecho(
        crearEquipo(comoAdmin("/api/admin/equipos", "POST", { nombre: `Equipo ${i + 1}` })),
        201,
      );
      const sesion = await entrar(
        peticionWeb("/api/sesion", { metodo: "POST", cuerpo: { codigo: equipo.codigo } }),
      );
      expect(sesion.status).toBe(200);
      const cookie = (sesion.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
      equipos.push({ id: equipo.id, nombre: equipo.nombre, cookie });
      codigos.set(equipo.id, equipo.codigo);
    }

    await pasarA("entrenamiento");
    for (const [i, equipo] of equipos.entries()) {
      if (!opciones.sinModelo?.includes(i)) {
        await hecho(
          enviarModelo(
            peticionDeNotebook("/api/v1/modelos", {
              codigo: codigos.get(equipo.id),
              cuerpo: modeloDePrueba({ nombre: `modelo de ${equipo.nombre}` }),
            }),
          ),
          201,
        );
      }
      if (!opciones.sinForja?.includes(i)) {
        await hecho(
          guardarForja(
            peticionWeb("/api/equipo/forja", {
              metodo: "PUT",
              cuerpo: {
                ...FORJA_DE_PRUEBA,
                nombre: `Gladiador ${i + 1}`,
                arma: ARMAS[i % ARMAS.length],
                armadura: ARMADURAS[i % ARMADURAS.length],
              },
              cookie: equipo.cookie,
            }),
          ),
          200,
        );
      }
    }
    return equipos;
  }

  /**
   * Juega el torneo entero haciendo en cada momento lo que el panel de admin dice que toca.
   * En cada fase de puntos extra, el primer clasificado reparte los suyos y el resto no.
   * Devuelve las fases por las que ha pasado.
   */
  async function jugarHastaElFinal(equipos: readonly EquipoDelTorneo[]): Promise<Fase[]> {
    const fases: Fase[] = [];
    for (let paso = 0; paso < 80; paso++) {
      const estado = await torneo();
      if (estado.siguiente === null) {
        return fases;
      }
      if (estado.siguiente.accion === "subronda") {
        const { subronda } = estado.siguiente;
        await hecho(lanzarSubronda(comoAdmin("/api/admin/torneo/subronda", "POST", { subronda })), 201);
      } else if (estado.siguiente.accion === "desempate") {
        const { tanda } = estado.siguiente;
        await hecho(lanzarDesempate(comoAdmin("/api/admin/torneo/desempate", "POST", { tanda })), 201);
      } else {
        if (estado.puntosExtra) {
          const primero = equipos.find((equipo) => equipo.id === estado.puntosExtra.clasificados[0]);
          await hecho(
            repartirPuntosExtra(
              peticionWeb("/api/equipo/bonus", {
                metodo: "PUT",
                cuerpo: { puntos: { fuerza: 0, velocidad: 3, defensa: 0 } },
                cookie: primero?.cookie,
              }),
            ),
            200,
          );
        }
        const { fase } = await pasarA(estado.siguiente.fase);
        fases.push(fase);
      }
    }
    throw new Error("El torneo no se acaba: demasiados pasos.");
  }

  /** Comprueba que de una ronda han pasado los que más puntos tenían. */
  async function pasanLosMejores(ronda: number, siguiente: number) {
    const puntos = await puntosEnRonda(ronda);
    const clasificados = await participantes(siguiente);
    const eliminados = [...puntos.keys()].filter((id) => !clasificados.includes(id));
    const peorClasificado = Math.min(...clasificados.map((id) => puntos.get(id) ?? 0));
    const mejorEliminado = Math.max(...eliminados.map((id) => puntos.get(id) ?? 0));
    expect(peorClasificado).toBeGreaterThanOrEqual(mejorEliminado);
  }

  /** Cuántos combates de subronda hay en una ronda y cuántos de ellos son contra el león. */
  async function combatesDeSubronda(ronda: number) {
    const combates = (await filas("torneo_combates")).filter(
      (combate) => combate.ronda === ronda && !combate.es_desempate,
    );
    return {
      total: combates.length,
      contraElLeon: combates.filter((combate) => combate.equipo_b === null).length,
    };
  }

  it("10 equipos: ronda 1 con todos, ronda 2 con 5 y final con 3; juegan también los que no tienen modelo o forja", async () => {
    // El equipo 9 no forja y el 10 no envía ningún modelo.
    const equipos = await prepararTaller(10, { sinForja: [8], sinModelo: [9] });
    const sinForja = equipos[8];
    const sinModelo = equipos[9];

    const cierre = await pasarA("mercado_cerrado");
    expect(cierre).toMatchObject({
      gladiadores: 10,
      conModeloPorDefecto: ["Equipo 10"],
      conForjaPorDefecto: ["Equipo 9"],
    });

    expect(await jugarHastaElFinal(equipos)).toEqual([
      "ronda_1",
      "bonus_1",
      "ronda_2",
      "bonus_2",
      "final",
      "premios",
    ]);

    // Ronda 1: 5 subrondas de 5 combates, sin león. Ronda 2 con 5: 3 combates y uno es contra el león.
    expect(await combatesDeSubronda(1)).toEqual({ total: 25, contraElLeon: 0 });
    expect(await combatesDeSubronda(2)).toEqual({ total: 9, contraElLeon: 3 });
    expect(await combatesDeSubronda(3)).toEqual({ total: 3, contraElLeon: 0 });

    expect(await participantes(1)).toEqual(equipos.map((equipo) => equipo.id));
    const enRonda2 = await participantes(2);
    const finalistas = await participantes(3);
    expect(enRonda2).toHaveLength(5);
    expect(finalistas).toHaveLength(3);
    expect(enRonda2).toEqual(expect.arrayContaining(finalistas));
    await pasanLosMejores(1, 2);
    await pasanLosMejores(2, 3);

    // Los equipos sin modelo o sin forja han jugado la ronda 1 entera, como los demás.
    const combates = await filas("torneo_combates");
    for (const equipo of [sinForja, sinModelo]) {
      const suyos = combates.filter(
        (combate) =>
          combate.ronda === 1 &&
          !combate.es_desempate &&
          (combate.equipo_a === equipo?.id || combate.equipo_b === equipo?.id),
      );
      expect(suyos).toHaveLength(5);
    }

    // Puntos extra: los 5 de la ronda 2 tienen los de la ronda 1, y los 3 finalistas, además, los de la 2.
    const extras = await filas("torneo_bonus");
    const conExtra = (fase: string) =>
      extras.filter((fila) => fila.fase === fase).map((fila) => fila.equipo_id).sort();
    expect(conExtra("bonus_1")).toEqual([...enRonda2].sort());
    expect(conExtra("bonus_2")).toEqual([...finalistas].sort());
    // En cada fase solo ha repartido el primer clasificado: al resto se les han repartido solos.
    expect(extras.filter((fila) => !fila.automatico)).toHaveLength(2);
    expect(extras.filter((fila) => fila.automatico)).toHaveLength(6);
    for (const fila of extras) {
      expect(fila.fuerza + fila.velocidad + fila.defensa).toBe(3);
    }

    // Premios: ranking con los 10, el podio sale de la final y después van los de la ronda 2.
    const final = await torneo();
    expect(final).toMatchObject({ fase: "premios", siguiente: null, puntosExtra: null });
    expect(final.ranking).toHaveLength(10);
    expect(new Set(final.ranking).size).toBe(10);
    expect([...final.ranking.slice(0, 3)].sort()).toEqual([...finalistas].sort());
    expect([...final.ranking.slice(0, 5)].sort()).toEqual([...enRonda2].sort());
    expect(final.ranking.slice(0, 3)).toEqual(
      final.ronda.clasificacion.map((fila: { equipoId: string }) => fila.equipoId),
    );
    const campeon = final.gladiadores.find(
      (gladiador: { equipoId: string }) => gladiador.equipoId === final.ranking[0],
    );
    expect(final.mensaje).toBe(`🏆 Premios: gana «${campeon.nombre}».`);
    // Los finalistas juegan con 5 + 3 + 3 puntos.
    for (const id of finalistas) {
      const { puntos } = final.gladiadores.find((uno: { equipoId: string }) => uno.equipoId === id);
      expect(puntos.fuerza + puntos.velocidad + puntos.defensa).toBe(11);
    }

    // El proyector y los equipos ven el mismo final.
    const proyector = await hecho(verArena(comoAdmin("/api/arena/subronda")), 200);
    expect(proyector.ranking).toEqual(final.ranking);
    const comoEquipo = await hecho(
      verTorneoDeEquipo(peticionWeb("/api/equipo/torneo", { cookie: sinModelo?.cookie })),
      200,
    );
    expect(comoEquipo.ranking).toEqual(final.ranking);
    expect(comoEquipo.equipoId).toBe(sinModelo?.id);
  });

  it("7 equipos: en la ronda 1 hay león en cada subronda; la ronda 2 la juegan 4", async () => {
    const equipos = await prepararTaller(7);
    await pasarA("mercado_cerrado");
    expect(await jugarHastaElFinal(equipos)).toEqual([
      "ronda_1",
      "bonus_1",
      "ronda_2",
      "bonus_2",
      "final",
      "premios",
    ]);

    expect(await combatesDeSubronda(1)).toEqual({ total: 20, contraElLeon: 5 });
    expect(await combatesDeSubronda(2)).toEqual({ total: 6, contraElLeon: 0 });
    expect(await combatesDeSubronda(3)).toEqual({ total: 3, contraElLeon: 0 });
    expect(await participantes(2)).toHaveLength(4);
    expect(await participantes(3)).toHaveLength(3);
    await pasanLosMejores(1, 2);
    await pasanLosMejores(2, 3);

    const { ranking } = await torneo();
    expect(new Set(ranking).size).toBe(7);
  });

  it("5 equipos: se salta la ronda 2 y de la ronda 1 pasan 3 a la final", async () => {
    const equipos = await prepararTaller(5);
    await pasarA("mercado_cerrado");
    expect(await jugarHastaElFinal(equipos)).toEqual(["ronda_1", "bonus_1", "final", "premios"]);

    expect(await combatesDeSubronda(1)).toEqual({ total: 15, contraElLeon: 5 });
    expect(await combatesDeSubronda(2)).toEqual({ total: 0, contraElLeon: 0 });
    expect(await combatesDeSubronda(3)).toEqual({ total: 3, contraElLeon: 0 });
    expect(await participantes(2)).toEqual([]);
    const finalistas = await participantes(3);
    expect(finalistas).toHaveLength(3);
    await pasanLosMejores(1, 3);

    const final = await torneo();
    expect(new Set(final.ranking).size).toBe(5);
    expect([...final.ranking.slice(0, 3)].sort()).toEqual([...finalistas].sort());
    // Los finalistas juegan con 5 + 3 puntos: solo hay una fase de puntos extra.
    for (const id of finalistas) {
      const { puntos } = final.gladiadores.find((uno: { equipoId: string }) => uno.equipoId === id);
      expect(puntos.fuerza + puntos.velocidad + puntos.defensa).toBe(8);
    }
  });

  it("3 equipos: solo se juega la final", async () => {
    const equipos = await prepararTaller(3);
    await pasarA("mercado_cerrado");
    expect(await jugarHastaElFinal(equipos)).toEqual(["final", "premios"]);

    expect(await combatesDeSubronda(3)).toEqual({ total: 3, contraElLeon: 0 });
    expect(await participantes(1)).toEqual([]);
    expect(await filas("torneo_bonus")).toEqual([]);
    const { ranking } = await torneo();
    expect([...ranking].sort()).toEqual(equipos.map((equipo) => equipo.id).sort());
  });

  it("2 equipos: la final es entre los dos, a tres combates", async () => {
    const equipos = await prepararTaller(2);
    await pasarA("mercado_cerrado");
    expect(await jugarHastaElFinal(equipos)).toEqual(["final", "premios"]);

    const combates = (await filas("torneo_combates")).filter((combate) => !combate.es_desempate);
    expect(combates).toHaveLength(3);
    for (const combate of combates) {
      expect([combate.equipo_a, combate.equipo_b].sort()).toEqual(equipos.map((equipo) => equipo.id).sort());
    }
    const { ranking } = await torneo();
    expect([...ranking].sort()).toEqual(equipos.map((equipo) => equipo.id).sort());
  });
});
