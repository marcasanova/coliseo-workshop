/**
 * Sparring: combates de prueba contra los bots (docs/web.md §2). El servidor simula el
 * combate con el motor, guarda el resultado y devuelve el registro para animarlo.
 */
import { randomInt } from "node:crypto";
import {
  decisorDeModelo,
  esBot,
  gladiadorDeBot,
  resumenDe,
  simularCombate,
  statsDeGladiador,
  type Bot,
  type Gladiador,
  type ResumenCombate,
} from "@coliseo/motor";
import { equipoQuePuede } from "./acceso";
import { modeloActivoIdDe, modeloParaLuchar, respuestaModeloAjeno } from "./biblioteca";
import { forjaDe } from "./forja";
import { modeloDeReferencia } from "./modelo-de-referencia";
import { cuerpoDe, respuesta } from "./respuestas";
import { db } from "./supabase";

export type Medallas = Record<Bot, boolean>;

/** Medallas del equipo: una por cada bot al que ha vencido alguna vez. */
export async function medallasDe(equipoId: string): Promise<Medallas> {
  const { data, error } = await db()
    .from("sparring")
    .select("bot")
    .eq("equipo_id", equipoId)
    .eq("resultado", "victoria")
    .overrideTypes<{ bot: Bot }[]>();
  if (error) throw new Error(error.message);
  const vencidos = new Set(data.map((fila) => fila.bot));
  return {
    facil: vencidos.has("facil"),
    medio: vencidos.has("medio"),
    dificil: vencidos.has("dificil"),
    leon: vencidos.has("leon"),
  };
}

/** Lo que la web necesita para pintar a un luchador. */
function ficha(gladiador: Gladiador) {
  return {
    nombre: gladiador.nombre,
    arma: gladiador.arma,
    armadura: gladiador.armadura,
    stats: statsDeGladiador(gladiador),
    esLeon: gladiador.esLeon === true,
  };
}

/** Lo que se le dice al equipo al acabar el combate. */
export function mensajeDeSparring(resumen: ResumenCombate, rival: string, medallaNueva: boolean): string {
  const jugadas = `tu modelo acertó ${resumen.aciertos} de ${resumen.turnos} jugadas`;
  if (resumen.resultado === "victoria") {
    const medalla = medallaNueva ? " 🏅 ¡Medalla nueva!" : "";
    return `🏆 ¡Victoria contra el ${rival}! Te quedan ${resumen.vidaFinal} de vida y ${jugadas}.${medalla}`;
  }
  return resumen.resultado === "derrota"
    ? `💀 Derrota contra el ${rival}: ${jugadas}.`
    : `🤝 Empate contra el ${rival}: ${jugadas}.`;
}

/** `POST /api/equipo/sparring`: `{ bot, modeloId? }`. Sin `modeloId` lucha el modelo activo. */
export async function lucharEnSparring(peticion: Request): Promise<Response> {
  const equipo = await equipoQuePuede(peticion, "sparring");
  if (equipo instanceof Response) {
    return equipo;
  }

  const { bot, modeloId } = await cuerpoDe(peticion);
  if (!esBot(bot)) {
    return respuesta(400, { mensaje: "❌ Elige un rival: fácil, medio, difícil o el león." });
  }

  const sinElegir = modeloId === undefined || modeloId === null;
  const elegido = sinElegir ? await modeloActivoIdDe(equipo.id) : modeloId;
  if (sinElegir && !elegido) {
    return respuesta(409, { mensaje: "❌ Antes de luchar, envía un modelo desde el notebook." });
  }
  const modelo = await modeloParaLuchar(equipo.id, elegido);
  if (!modelo) {
    return respuestaModeloAjeno();
  }

  const forja = await forjaDe(equipo.id);
  if (!forja) {
    return respuesta(409, { mensaje: "❌ Antes de luchar, forja tu gladiador." });
  }

  const gladiador: Gladiador = {
    id: equipo.id,
    nombre: forja.nombre,
    arma: forja.arma,
    armadura: forja.armadura,
    puntos: forja.puntos,
    decisor: decisorDeModelo(modelo.json),
  };
  const rival = gladiadorDeBot(bot, bot === "dificil" ? modeloDeReferencia() : undefined);

  // La semilla se guarda: con ella el combate se puede repetir idéntico.
  const semilla = randomInt(0, 2 ** 31 - 1);
  const registro = simularCombate(gladiador, rival, { semilla });
  const resumen = resumenDe(registro, "a");

  const medallas = await medallasDe(equipo.id);
  const medallaNueva = resumen.resultado === "victoria" && !medallas[bot];

  const { data, error } = await db()
    .from("sparring")
    .insert({
      equipo_id: equipo.id,
      modelo_id: modelo.id,
      bot,
      semilla,
      resultado: resumen.resultado,
      vida_final: resumen.vidaFinal,
      turnos: resumen.turnos,
      aciertos: resumen.aciertos,
    })
    .select("id")
    .single<{ id: string }>();
  if (error) throw new Error(error.message);

  return respuesta(201, {
    id: data.id,
    bot,
    semilla,
    ...resumen,
    registro,
    gladiador: { ...ficha(gladiador), color1: forja.color1, color2: forja.color2, grito: forja.grito },
    rival: ficha(rival),
    modelo: { id: modelo.id, numero: modelo.numero, nombre: modelo.nombre },
    medallas: { ...medallas, [bot]: medallas[bot] || resumen.resultado === "victoria" },
    medallaNueva,
    mensaje: mensajeDeSparring(resumen, rival.nombre, medallaNueva),
  });
}
