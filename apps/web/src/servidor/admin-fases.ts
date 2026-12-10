/**
 * Cambio de fase del taller (docs/web.md §5). Solo se avanza a la fase siguiente o se
 * vuelve a la anterior; cada paso hace lo que le toca: cerrar el mercado congela los
 * gladiadores, empezar una ronda apunta quién la juega, etc.
 */
import { sinSesionDeAdmin } from "./acceso";
import { faseActual } from "./estado";
import { esFase, faseAnterior, NOMBRE_FASE, rondaDeFase, siguienteFase, type Fase } from "./fases";
import { FORJA_POR_DEFECTO, modeloPorDefecto, NOMBRE_MODELO_POR_DEFECTO } from "./por-defecto";
import { cuerpoDe, respuesta } from "./respuestas";
import { db } from "./supabase";
import { cuantosEquipos, gladiadoresCongelados, pasarDeFase, type Congelado } from "./torneo-datos";

/** Código de Postgres de las excepciones que lanzan nuestras funciones. */
const EXCEPCION_PROPIA = "P0001";

/** Otra petición ha cambiado la fase entre que se ha leído y se ha ido a cambiar. */
const cambioALaVez = () => respuesta(409, { mensaje: "❌ La fase acaba de cambiar. Recarga el panel." });

/** «A», «A y B», «A, B y C». */
function enumerar(nombres: readonly string[]): string {
  return nombres.length <= 1
    ? nombres.join("")
    : `${nombres.slice(0, -1).join(", ")} y ${nombres[nombres.length - 1]}`;
}

/** `PUT /api/admin/fase`: `{ fase }`. */
export async function cambiarFase(peticion: Request): Promise<Response> {
  const sinAdmin = sinSesionDeAdmin(peticion);
  if (sinAdmin) return sinAdmin;

  const { fase: pedida } = await cuerpoDe(peticion);
  if (!esFase(pedida)) {
    return respuesta(400, { mensaje: "❌ Esa fase no existe." });
  }

  const actual = await faseActual();
  if (pedida === actual) {
    return respuesta(200, { fase: actual, mensaje: `ℹ️ El taller ya está en «${NOMBRE_FASE[actual]}».` });
  }
  if (pedida === faseAnterior(actual)) {
    return retroceder(actual, pedida);
  }

  // Hasta que se cierra el mercado cuentan los equipos; después, los gladiadores congelados.
  const antesDelCierre = actual === "preparacion" || actual === "entrenamiento";
  const gladiadores = antesDelCierre ? [] : await gladiadoresCongelados();
  const cuantos = antesDelCierre ? await cuantosEquipos() : gladiadores.length;

  if (actual === "mercado_cerrado" && cuantos < 2) {
    return respuesta(409, {
      mensaje:
        "❌ Hacen falta al menos 2 gladiadores para jugar el torneo. Vuelve al entrenamiento y crea más equipos.",
    });
  }
  const siguiente = siguienteFase(actual, cuantos);
  if (pedida !== siguiente) {
    const loSiguiente = siguiente ? ` Lo siguiente es «${NOMBRE_FASE[siguiente]}».` : "";
    return respuesta(409, {
      mensaje: `❌ De «${NOMBRE_FASE[actual]}» no se puede pasar a «${NOMBRE_FASE[pedida]}».${loSiguiente}`,
    });
  }

  switch (actual) {
    case "preparacion":
      return (await pasarDeFase(actual, pedida, { ronda: null }))
        ? respuesta(200, { fase: pedida, mensaje: `✅ Fase: «${NOMBRE_FASE[pedida]}».` })
        : cambioALaVez();
    case "entrenamiento":
      return cerrarMercado(cuantos);
    case "mercado_cerrado":
      return empezarTorneo(pedida, gladiadores);
    default:
      throw new Error(`No se sabe pasar de «${actual}» a «${pedida}».`);
  }
}

/** Vuelve a la fase anterior. Reabrir el mercado descongela los gladiadores. */
async function retroceder(actual: Fase, anterior: Fase): Promise<Response> {
  if (!(await pasarDeFase(actual, anterior, { ronda: null }))) {
    return cambioALaVez();
  }
  if (actual !== "mercado_cerrado") {
    return respuesta(200, { fase: anterior, mensaje: `✅ Fase: «${NOMBRE_FASE[anterior]}».` });
  }
  // Si este borrado fallara no pasaría nada: al cerrar el mercado se vuelven a congelar todos.
  const { error } = await db().from("gladiadores_congelados").delete().not("equipo_id", "is", null);
  if (error) throw new Error(error.message);
  return respuesta(200, {
    fase: anterior,
    mensaje: `✅ Fase: «${NOMBRE_FASE[anterior]}». El mercado vuelve a estar abierto.`,
  });
}

/**
 * De «entrenamiento» a «mercado_cerrado»: congela una copia del gladiador de cada equipo.
 * Al equipo que no ha enviado ningún modelo se le asigna el modelo por defecto, y al que
 * no ha forjado, la forja por defecto: así juegan todos.
 */
async function cerrarMercado(equipos: number): Promise<Response> {
  if (equipos < 2) {
    return respuesta(409, {
      mensaje: "❌ Hacen falta al menos 2 equipos para cerrar el mercado y jugar el torneo.",
    });
  }

  const { error } = await db().rpc("cerrar_mercado", {
    p_modelo_por_defecto: modeloPorDefecto(),
    p_nombre_modelo_por_defecto: NOMBRE_MODELO_POR_DEFECTO,
    p_forja_por_defecto: FORJA_POR_DEFECTO,
  });
  if (error?.code === EXCEPCION_PROPIA) {
    return cambioALaVez();
  }
  if (error) throw new Error(error.message);

  const gladiadores = await gladiadoresCongelados();
  const conModeloPorDefecto = gladiadores.filter((uno) => uno.modeloPorDefecto).map((uno) => uno.equipo);
  const conForjaPorDefecto = gladiadores.filter((uno) => uno.forjaPorDefecto).map((uno) => uno.equipo);

  const avisos = [
    `🔒 Mercado cerrado: ${gladiadores.length} gladiadores listos para el torneo.`,
    conModeloPorDefecto.length > 0
      ? `Sin modelo propio (juegan con el modelo de reserva): ${enumerar(conModeloPorDefecto)}.`
      : "",
    conForjaPorDefecto.length > 0
      ? `Sin forjar (llevan el equipo por defecto): ${enumerar(conForjaPorDefecto)}.`
      : "",
  ];
  return respuesta(200, {
    fase: "mercado_cerrado",
    gladiadores: gladiadores.length,
    conModeloPorDefecto,
    conForjaPorDefecto,
    mensaje: avisos.filter(Boolean).join(" "),
  });
}

/** De «mercado_cerrado» a la primera ronda que toque: la juegan todos los gladiadores. */
async function empezarTorneo(primera: Fase, gladiadores: readonly Congelado[]): Promise<Response> {
  const ronda = rondaDeFase(primera);
  if (ronda === null) {
    throw new Error(`En «${primera}» no se juegan combates.`);
  }
  const ids = gladiadores.map((uno) => uno.equipoId);
  if (!(await pasarDeFase("mercado_cerrado", primera, { ronda, participantes: { ronda, ids } }))) {
    return cambioALaVez();
  }
  return respuesta(200, {
    fase: primera,
    mensaje: `✅ Fase: «${NOMBRE_FASE[primera]}». Juegan ${ids.length} gladiadores.`,
  });
}
