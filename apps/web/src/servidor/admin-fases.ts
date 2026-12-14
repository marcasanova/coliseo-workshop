/**
 * Cambio de fase del taller (docs/web.md §5). Solo se avanza a la fase siguiente o se
 * vuelve a la anterior; cada paso hace lo que le toca: cerrar el mercado congela los
 * gladiadores, empezar una ronda apunta quién la juega, etc.
 */
import { planDelTorneo } from "@coliseo/motor";
import { sinSesionDeAdmin } from "./acceso";
import { faseActual } from "./estado";
import { esFase, faseAnterior, NOMBRE_FASE, rondaDeFase, siguienteFase, type Fase } from "./fases";
import { FORJA_POR_DEFECTO, modeloPorDefecto, NOMBRE_MODELO_POR_DEFECTO } from "./por-defecto";
import { cuerpoDe, respuesta } from "./respuestas";
import { puntosExtraAutomaticos } from "./ronda";
import { db } from "./supabase";
import { mensajeDeRondaAMedias, situacionDeRonda } from "./torneo";
import {
  cuantosEquipos,
  gladiadoresCongelados,
  participantesDe,
  pasarDeFase,
  puntosExtra,
  type Congelado,
} from "./torneo-datos";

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
    case "ronda_1":
    case "ronda_2":
    case "final":
      return acabarRonda(actual, pedida, gladiadores);
    case "bonus_1":
    case "bonus_2":
      return empezarRondaTrasLosPuntosExtra(actual, pedida, gladiadores);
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

/**
 * Al acabar una ronda: de la 1 y la 2 se pasa a los puntos extra, apuntando quién se ha
 * clasificado; de la final, a los premios. Antes tienen que estar jugadas todas las
 * subrondas y resueltos los empates que decidan algo.
 */
async function acabarRonda(
  actual: Fase,
  siguiente: Fase,
  gladiadores: readonly Congelado[],
): Promise<Response> {
  const ronda = rondaDeFase(actual);
  if (ronda === null) {
    throw new Error(`En «${actual}» no se juegan combates.`);
  }
  const nombreDe = (equipoId: string) =>
    gladiadores.find((uno) => uno.equipoId === equipoId)?.nombre ?? "";

  const { situacion } = await situacionDeRonda(ronda, gladiadores.length);
  if (!situacion.completa) {
    return respuesta(409, { mensaje: mensajeDeRondaAMedias(actual, situacion) });
  }
  if (situacion.pendientes.length > 0) {
    return respuesta(409, {
      mensaje: "❌ Hay un empate por resolver antes de seguir: lanza el desempate.",
    });
  }

  if (situacion.plazas === "todas") {
    // Era la final: el torneo ha terminado.
    if (!(await pasarDeFase(actual, siguiente, { ronda: null }))) {
      return cambioALaVez();
    }
    const podio = situacion.orden.map((id, i) => `${i + 1}.º «${nombreDe(id)}»`);
    return respuesta(200, {
      fase: siguiente,
      podio: situacion.orden,
      mensaje: `🏆 Fase: «${NOMBRE_FASE[siguiente]}». ${podio.join(", ")}.`,
    });
  }

  // Los clasificados entran en la ronda siguiente en el orden en que han quedado.
  const clasificados = situacion.orden.slice(0, situacion.plazas);
  const proxima = planDelTorneo(gladiadores.length).find((etapa) => etapa.ronda > ronda);
  if (!proxima) {
    throw new Error(`Después de la ronda ${ronda} no hay ninguna otra.`);
  }
  const hecho = await pasarDeFase(actual, siguiente, {
    ronda: null,
    participantes: { ronda: proxima.ronda, ids: clasificados },
  });
  if (!hecho) {
    return cambioALaVez();
  }
  return respuesta(200, {
    fase: siguiente,
    clasificados,
    mensaje:
      `✅ Fase: «${NOMBRE_FASE[siguiente]}». Se clasifican ${clasificados.length} gladiadores: ` +
      `${enumerar(clasificados.map(nombreDe))}.`,
  });
}

/**
 * De los puntos extra a la ronda siguiente. Al clasificado que no ha repartido los suyos
 * se le reparten solos, a partes iguales: nadie juega con menos puntos por despiste.
 */
async function empezarRondaTrasLosPuntosExtra(
  actual: Fase,
  siguiente: Fase,
  gladiadores: readonly Congelado[],
): Promise<Response> {
  const ronda = rondaDeFase(siguiente);
  if (ronda === null) {
    throw new Error(`En «${siguiente}» no se juegan combates.`);
  }

  const [clasificados, extras] = await Promise.all([participantesDe(ronda), puntosExtra()]);
  const sinRepartir = clasificados.filter(
    (id) => !extras.some((extra) => extra.equipoId === id && extra.fase === actual),
  );
  if (sinRepartir.length > 0) {
    // Si el equipo los reparte justo ahora, gana lo suyo: aquí no se pisa nada.
    const { error } = await db()
      .from("torneo_bonus")
      .upsert(
        sinRepartir.map((id) => ({
          equipo_id: id,
          fase: actual,
          ...puntosExtraAutomaticos(),
          automatico: true,
        })),
        { onConflict: "equipo_id,fase", ignoreDuplicates: true },
      );
    if (error) throw new Error(error.message);
  }

  if (!(await pasarDeFase(actual, siguiente, { ronda }))) {
    return cambioALaVez();
  }
  const nombres = sinRepartir.map(
    (id) => gladiadores.find((uno) => uno.equipoId === id)?.nombre ?? "",
  );
  const aviso =
    nombres.length > 0
      ? ` Puntos extra repartidos automáticamente (no los habían repartido): ${enumerar(nombres)}.`
      : "";
  return respuesta(200, {
    fase: siguiente,
    mensaje: `✅ Fase: «${NOMBRE_FASE[siguiente]}». Juegan ${clasificados.length} gladiadores.${aviso}`,
  });
}

/**
 * `POST /api/admin/reiniciar`: `{ conservarEquipos }` o `{ soloTorneo: true }`.
 *
 * Con `soloTorneo`, borra los combates, la clasificación y los puntos extra y vuelve a
 * «mercado_cerrado»: se quedan los equipos, los modelos, las forjas, el sparring y los
 * gladiadores congelados, para volver a jugar el mismo torneo.
 *
 * Sin eso, borra modelos, forjas, sparring y torneo y vuelve a la preparación; sirve
 * entre el ensayo y el taller. Hay que decir expresamente si se conservan los equipos:
 * no hay valor por defecto para algo que borra.
 */
export async function reiniciarTaller(peticion: Request): Promise<Response> {
  const sinAdmin = sinSesionDeAdmin(peticion);
  if (sinAdmin) return sinAdmin;

  const { conservarEquipos, soloTorneo } = await cuerpoDe(peticion);
  if (soloTorneo === true) {
    return reiniciarSoloElTorneo();
  }
  if (soloTorneo !== undefined && soloTorneo !== false) {
    return respuesta(400, { mensaje: "❌ soloTorneo tiene que ser true o false." });
  }
  if (typeof conservarEquipos !== "boolean") {
    return respuesta(400, {
      mensaje: "❌ Indica si quieres conservar los equipos (conservarEquipos: true o false).",
    });
  }

  const { error } = await db().rpc("reiniciar_taller", { p_conservar_equipos: conservarEquipos });
  if (error) throw new Error(error.message);

  const equipos = await cuantosEquipos();
  const queda = conservarEquipos
    ? `Se ${equipos === 1 ? "conserva el equipo y su código" : `conservan los ${equipos} equipos y sus códigos`}.`
    : "También se han borrado los equipos.";
  return respuesta(200, {
    fase: "preparacion",
    equipos,
    mensaje: `♻️ Taller reiniciado: se han borrado los modelos, las forjas, el sparring y el torneo. ${queda}`,
  });
}

/** Borra el resultado del torneo y vuelve a «mercado_cerrado», con los mismos gladiadores. */
async function reiniciarSoloElTorneo(): Promise<Response> {
  const { error } = await db().rpc("reiniciar_torneo");
  if (error?.code === EXCEPCION_PROPIA) {
    return respuesta(409, {
      mensaje: "❌ Todavía no hay torneo que reiniciar: el mercado no se ha cerrado.",
    });
  }
  if (error) throw new Error(error.message);

  const { count, error: errorDeCuenta } = await db()
    .from("gladiadores_congelados")
    .select("*", { count: "exact", head: true });
  if (errorDeCuenta) throw new Error(errorDeCuenta.message);
  const gladiadores = count ?? 0;
  const quedan =
    gladiadores === 1
      ? "Se conserva el gladiador, con su modelo y su forja."
      : `Se conservan los ${gladiadores} gladiadores, con sus modelos y sus forjas.`;

  return respuesta(200, {
    fase: "mercado_cerrado",
    gladiadores,
    mensaje:
      `♻️ Torneo reiniciado: se han borrado los combates, la clasificación y los puntos extra. ` +
      `${quedan} El mercado sigue cerrado: se puede volver a jugar.`,
  });
}
