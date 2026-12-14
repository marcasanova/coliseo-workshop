/**
 * El torneo (docs/torneo.md y docs/web.md §8): lanzar subrondas y desempates, repartir los
 * puntos extra y contar cómo va. Las reglas las pone `@coliseo/motor`; aquí se leen los
 * gladiadores congelados, se simulan los combates y se guardan.
 */
import { randomInt } from "node:crypto";
import {
  calendarioTriangular,
  crearAzar,
  decisorDeModelo,
  emparejar,
  gladiadorDeBot,
  planDelTorneo,
  PUNTOS_EXTRA_POR_RONDA,
  rankingFinal,
  simularCombate,
  statsDe,
  todosContraTodos,
  TORNEO,
  validarPuntos,
  VIDA_INICIAL,
  type Duelo,
  type EtapaTorneo,
  type Gladiador,
  type Puntos,
  type Ronda,
} from "@coliseo/motor";
import { equipoDeSesion, equipoQuePuede, sinSesionDeAdmin } from "./acceso";
import { faseActual } from "./estado";
import { NOMBRE_FASE, rondaDeFase, siguienteFase, type Fase } from "./fases";
import { cuerpoDe, respuesta } from "./respuestas";
import { puntosEnRonda, situacionDe, type SituacionDeRonda } from "./ronda";
import { db } from "./supabase";
import {
  combatesDe,
  gladiadoresCongelados,
  guardarCombates,
  modelosCongelados,
  participantesDe,
  puntosExtra,
  registrosDe,
  type Combate,
  type CombateNuevo,
  type Congelado,
  type FaseDeBonus,
  type PuntosExtra,
} from "./torneo-datos";

/** Semilla nueva para un combate o un sorteo. Se guarda: con ella se repite idéntico. */
const semillaNueva = () => randomInt(0, 2 ** 31 - 1);

const cuantos = (numero: number, uno: string, varios: string) => `${numero} ${numero === 1 ? uno : varios}`;

const SUBRONDA_YA_JUGADA = "❌ Esa subronda ya se ha jugado.";
const DESEMPATE_YA_JUGADO = "❌ Ese desempate ya se ha jugado.";

function esFaseDeBonus(fase: Fase): fase is FaseDeBonus {
  return fase === "bonus_1" || fase === "bonus_2";
}

/** La ronda que se enseña en cada fase: la que se juega o la que se acaba de jugar. */
function rondaALaVista(fase: Fase): Ronda | null {
  return rondaDeFase(fase) ?? (fase === "bonus_1" ? 1 : fase === "bonus_2" ? 2 : fase === "premios" ? 3 : null);
}

/** Cómo va una ronda, leyendo sus participantes y sus combates. */
export async function situacionDeRonda(
  ronda: Ronda,
  gladiadores: number,
): Promise<{ situacion: SituacionDeRonda; combates: Combate[] }> {
  const [ids, combates] = await Promise.all([participantesDe(ronda), combatesDe(ronda)]);
  return { situacion: situacionDe(ronda, ids, combates, gladiadores), combates };
}

/**
 * El orden final de todas las rondas jugadas, de la final hacia atrás, y con él el
 * ranking completo: quien llegó más lejos queda por delante.
 */
export async function rankingDelTorneo(gladiadores: number): Promise<string[]> {
  const rondas = planDelTorneo(gladiadores)
    .map((etapa) => etapa.ronda)
    .reverse();
  const ordenes = await Promise.all(
    rondas.map(async (ronda) => (await situacionDeRonda(ronda, gladiadores)).situacion.orden),
  );
  return rankingFinal(ordenes);
}

// Combates -----------------------------------------------------------------------------------

/** Simula los duelos de una subronda o de una tanda de desempate con los gladiadores congelados. */
async function simular(
  duelos: readonly Duelo[],
  gladiadores: readonly Congelado[],
  donde: { ronda: Ronda; esDesempate: boolean; subronda: number; vidaInicial: number },
): Promise<CombateNuevo[]> {
  const ids = [...new Set(duelos.flatMap((duelo) => (duelo.b === null ? [duelo.a] : [duelo.a, duelo.b])))];
  const [modelos, extras] = await Promise.all([modelosCongelados(ids), puntosExtra()]);

  const luchadores = new Map<string, Gladiador>();
  for (const id of ids) {
    const congelado = gladiadores.find((uno) => uno.equipoId === id);
    const modelo = modelos.get(id);
    if (!congelado || !modelo) {
      throw new Error(`El equipo ${id} juega el torneo pero no tiene gladiador congelado.`);
    }
    luchadores.set(id, {
      id,
      nombre: congelado.nombre,
      arma: congelado.arma,
      armadura: congelado.armadura,
      puntos: puntosEnRonda(congelado.puntos, extras, id, donde.ronda),
      decisor: decisorDeModelo(modelo),
    });
  }
  const luchador = (id: string): Gladiador => {
    const gladiador = luchadores.get(id);
    if (!gladiador) throw new Error(`Falta el gladiador del equipo ${id}.`);
    return gladiador;
  };

  return duelos.map((duelo, i) => {
    const semilla = semillaNueva();
    const rival = duelo.b === null ? gladiadorDeBot("leon") : luchador(duelo.b);
    const registro = simularCombate(luchador(duelo.a), rival, { semilla, vidaInicial: donde.vidaInicial });
    const ultimo = registro.turnos[registro.turnos.length - 1];
    return {
      ...donde,
      orden: i + 1,
      a: duelo.a,
      b: duelo.b,
      semilla,
      resultado: registro.resultado,
      vidaA: ultimo ? ultimo.a.vida : registro.vidaInicial.a,
      vidaB: ultimo ? ultimo.b.vida : registro.vidaInicial.b,
      turnos: registro.turnos.length,
      registro,
    };
  });
}

/** Deja apuntado por dónde va la ronda. El cambio en `torneo_estado` avisa al proyector. */
async function avisarAlProyector(fase: Fase, ronda: Ronda, subronda: number): Promise<void> {
  const { error } = await db()
    .from("torneo_estado")
    .update({ ronda, subronda, actualizado_en: new Date().toISOString() })
    .eq("id", true)
    .eq("fase", fase);
  if (error) throw new Error(error.message);
}

const fueraDeRonda = (fase: Fase) =>
  respuesta(409, { mensaje: `❌ Ahora no se juegan combates: el taller está en «${NOMBRE_FASE[fase]}».` });

const nombreDeRonda = (ronda: Ronda) => (ronda === 3 ? "Final" : `Ronda ${ronda}`);

/**
 * El número de subronda (o de tanda de desempate) que pide lanzar el panel. Se pide siempre:
 * si el servidor lanzara «la que toque», un doble clic jugaría dos seguidas en cuanto la
 * segunda petición llegara con la primera ya guardada.
 */
function numeroPedido(valor: unknown): number | null {
  return typeof valor === "number" && Number.isInteger(valor) && valor >= 1 ? valor : null;
}

/**
 * `POST /api/admin/torneo/subronda { subronda }`: sortea, simula y guarda esa subronda,
 * que tiene que ser la que toca.
 */
export async function lanzarSubronda(peticion: Request): Promise<Response> {
  const sinAdmin = sinSesionDeAdmin(peticion);
  if (sinAdmin) return sinAdmin;

  const pedida = numeroPedido((await cuerpoDe(peticion)).subronda);
  if (pedida === null) {
    return respuesta(400, {
      mensaje: "❌ Indica qué subronda quieres lanzar (subronda: 1, 2, 3…).",
    });
  }

  const fase = await faseActual();
  const ronda = rondaDeFase(fase);
  if (ronda === null) {
    return fueraDeRonda(fase);
  }

  const gladiadores = await gladiadoresCongelados();
  const { situacion, combates: jugados } = await situacionDeRonda(ronda, gladiadores.length);
  if (situacion.completa) {
    const queToca =
      situacion.pendientes.length > 0
        ? "Hay un empate por resolver: lanza el desempate."
        : "Pasa a la fase siguiente.";
    return respuesta(409, {
      mensaje: `❌ La ${nombreDeRonda(ronda).toLowerCase()} ya ha jugado sus ${situacion.totalSubrondas} subrondas. ${queToca}`,
    });
  }

  const subronda = situacion.subrondasJugadas + 1;
  if (pedida < subronda) {
    return respuesta(409, { mensaje: SUBRONDA_YA_JUGADA });
  }
  if (pedida > subronda) {
    return respuesta(409, {
      mensaje: `❌ Todavía no toca la subronda ${pedida}: la siguiente es la ${subronda}.`,
    });
  }

  // La final es un triangular fijo; en las rondas 1 y 2 se sortea, y si sobra uno le toca el
  // león: a uno que todavía no lo haya tenido en esta ronda (docs/torneo.md §2).
  const yaConLeon = jugados
    .filter((combate) => !combate.esDesempate && combate.b === null)
    .map((combate) => combate.a);
  const duelos =
    ronda === 3
      ? (calendarioTriangular(situacion.ids)[subronda - 1] ?? [])
      : emparejar(situacion.ids, crearAzar(semillaNueva()), { leon: true, yaConLeon }).duelos;
  const combates = await simular(duelos, gladiadores, {
    ronda,
    esDesempate: false,
    subronda,
    vidaInicial: VIDA_INICIAL,
  });

  // Si dos peticiones iguales llegan a la vez, la base de datos solo deja guardar una.
  if (!(await guardarCombates(combates))) {
    return respuesta(409, { mensaje: SUBRONDA_YA_JUGADA });
  }
  await avisarAlProyector(fase, ronda, subronda);

  return respuesta(201, {
    ronda,
    subronda,
    totalSubrondas: situacion.totalSubrondas,
    combates: combates.length,
    mensaje:
      `⚔️ ${nombreDeRonda(ronda)}, subronda ${subronda} de ${situacion.totalSubrondas}: ` +
      `${cuantos(combates.length, "combate jugado", "combates jugados")}.`,
  });
}

/**
 * `POST /api/admin/torneo/desempate { tanda }`: los empatados que se juegan algo (pasar de
 * ronda o un puesto del podio) combaten entre ellos, todos contra todos y a media vida.
 * La tanda tiene que ser la que toca.
 */
export async function lanzarDesempate(peticion: Request): Promise<Response> {
  const sinAdmin = sinSesionDeAdmin(peticion);
  if (sinAdmin) return sinAdmin;

  const pedida = numeroPedido((await cuerpoDe(peticion)).tanda);
  if (pedida === null) {
    return respuesta(400, {
      mensaje: "❌ Indica qué tanda de desempate quieres lanzar (tanda: 1, 2, 3…).",
    });
  }

  const fase = await faseActual();
  const ronda = rondaDeFase(fase);
  if (ronda === null) {
    return fueraDeRonda(fase);
  }

  const gladiadores = await gladiadoresCongelados();
  const { situacion, combates: jugados } = await situacionDeRonda(ronda, gladiadores.length);
  if (!situacion.completa) {
    return respuesta(409, { mensaje: mensajeDeRondaAMedias(fase, situacion) });
  }
  if (pedida <= situacion.tandas) {
    return respuesta(409, { mensaje: DESEMPATE_YA_JUGADO });
  }
  if (situacion.pendientes.length === 0) {
    return respuesta(409, { mensaje: "❌ No hay ningún empate que resolver." });
  }

  const tanda = situacion.tandas + 1;
  if (pedida > tanda) {
    return respuesta(409, {
      mensaje: `❌ Todavía no toca la tanda ${pedida} de desempate: la siguiente es la ${tanda}.`,
    });
  }

  const combates = await simular(situacion.pendientes.flatMap(todosContraTodos), gladiadores, {
    ronda,
    esDesempate: true,
    subronda: tanda,
    vidaInicial: VIDA_INICIAL * TORNEO.vidaEnDesempate,
  });
  if (!(await guardarCombates(combates))) {
    return respuesta(409, { mensaje: DESEMPATE_YA_JUGADO });
  }
  await avisarAlProyector(fase, ronda, situacion.subrondasJugadas);

  const despues = situacionDe(ronda, situacion.ids, [...jugados, ...combates], gladiadores.length);
  const resuelto = despues.pendientes.length === 0;
  return respuesta(201, {
    ronda,
    tanda,
    combates: combates.length,
    resuelto,
    mensaje:
      `⚔️ Desempate: ${cuantos(combates.length, "combate jugado", "combates jugados")} a media vida. ` +
      (resuelto ? "Empate resuelto." : "Sigue habiendo empate: lanza otro desempate."),
  });
}

/** Por qué no se puede seguir si a la ronda le quedan subrondas. */
export function mensajeDeRondaAMedias(fase: Fase, situacion: SituacionDeRonda): string {
  return (
    `❌ Todavía quedan subrondas por jugar en «${NOMBRE_FASE[fase]}»: ` +
    `van ${situacion.subrondasJugadas} de ${situacion.totalSubrondas}.`
  );
}

// Puntos extra -------------------------------------------------------------------------------

/** La ronda que se juega después de esa fase de puntos extra. */
function rondaTras(fase: FaseDeBonus, gladiadores: number): Ronda {
  const siguiente = siguienteFase(fase, gladiadores);
  const ronda = siguiente ? rondaDeFase(siguiente) : null;
  if (ronda === null) {
    throw new Error(`Después de «${fase}» no hay ninguna ronda.`);
  }
  return ronda;
}

/** `PUT /api/equipo/bonus`: `{ puntos: { fuerza, velocidad, defensa } }`. Solo los clasificados. */
export async function repartirPuntosExtra(peticion: Request): Promise<Response> {
  const equipo = await equipoQuePuede(peticion, "bonus");
  if (equipo instanceof Response) {
    return equipo;
  }
  const fase = await faseActual();
  if (!esFaseDeBonus(fase)) {
    return respuesta(403, { mensaje: "⛔ Ahora no se pueden repartir puntos extra." });
  }

  const gladiadores = await gladiadoresCongelados();
  const clasificados = await participantesDe(rondaTras(fase, gladiadores.length));
  if (!clasificados.includes(equipo.id)) {
    return respuesta(403, {
      mensaje: "⛔ Tu gladiador no se ha clasificado: no tiene puntos extra que repartir.",
    });
  }

  const resultado = validarPuntos((await cuerpoDe(peticion)).puntos, PUNTOS_EXTRA_POR_RONDA);
  if (!resultado.ok) {
    return respuesta(400, { mensaje: resultado.mensaje });
  }
  const { puntos } = resultado;

  const { error } = await db()
    .from("torneo_bonus")
    .upsert(
      { equipo_id: equipo.id, fase, ...puntos, automatico: false, actualizado_en: new Date().toISOString() },
      { onConflict: "equipo_id,fase" },
    );
  if (error) throw new Error(error.message);

  return respuesta(200, {
    puntosExtra: puntos,
    mensaje:
      `✅ Puntos extra guardados: +${puntos.fuerza} Fuerza, +${puntos.velocidad} Velocidad, ` +
      `+${puntos.defensa} Defensa. Puedes cambiarlos hasta que empiece la siguiente ronda.`,
  });
}

// Estado -------------------------------------------------------------------------------------

/**
 * Lo que tiene que hacer ahora el admin para que el taller siga. El número de subronda o
 * de tanda es el que el panel tiene que mandar al lanzarla.
 */
type Siguiente =
  | { accion: "fase"; fase: Fase }
  | { accion: "subronda"; subronda: number }
  | { accion: "desempate"; tanda: number }
  | null;

interface EstadoDelTorneo {
  fase: Fase;
  nombreFase: string;
  /** Las rondas que se juegan; vacío hasta que se cierra el mercado. */
  plan: EtapaTorneo[];
  gladiadores: Array<
    Omit<Congelado, "puntos"> & {
      /** Puntos de la forja más los puntos extra ganados. */
      puntos: Puntos;
      stats: Puntos;
    }
  >;
  ronda: {
    ronda: Ronda;
    participantes: string[];
    totalSubrondas: number;
    subrondasJugadas: number;
    completa: boolean;
    /** Cuántos pasan; `null` en la final. */
    plazas: number | null;
    clasificacion: Array<{
      equipoId: string;
      puntos: number;
      victorias: number;
      empates: number;
      derrotas: number;
      combates: number;
    }>;
    desempatesPendientes: string[][];
    tandasDeDesempate: number;
    /** Lo último que se ha jugado: una subronda o una tanda de desempate. */
    ultimo: {
      esDesempate: boolean;
      subronda: number;
      combates: Array<Omit<Combate, "ronda" | "esDesempate" | "subronda">>;
    } | null;
  } | null;
  /** Solo en las fases de puntos extra. */
  puntosExtra: {
    porRepartir: number;
    clasificados: string[];
    repartidos: Array<Omit<PuntosExtra, "fase">>;
  } | null;
  /** Solo en los premios: todos los equipos, del primero al último. */
  ranking: string[] | null;
  siguiente: Siguiente;
  mensaje: string;
}

/** Todo lo que hay que saber del torneo ahora mismo. Los registros turno a turno, solo si se piden. */
async function estadoDelTorneo(opciones: { conRegistros: boolean }): Promise<EstadoDelTorneo> {
  const [fase, congelados, extras] = await Promise.all([
    faseActual(),
    gladiadoresCongelados(),
    puntosExtra(),
  ]);
  const hayTorneo = congelados.length >= 2;
  const nombreFase = NOMBRE_FASE[fase];

  const gladiadores = congelados.map((congelado) => {
    const puntos = puntosEnRonda(congelado.puntos, extras, congelado.equipoId, 3);
    return { ...congelado, puntos, stats: statsDe(congelado.arma, congelado.armadura, puntos) };
  });
  const nombreDe = (equipoId: string | undefined) =>
    congelados.find((uno) => uno.equipoId === equipoId)?.nombre ?? "";

  const rondaVista = hayTorneo ? rondaALaVista(fase) : null;
  const vista = rondaVista === null ? null : await situacionDeRonda(rondaVista, congelados.length);
  const situacion = vista?.situacion ?? null;

  // Lo último jugado: la última tanda de desempate o, si no hay, la última subronda.
  let ultimo: NonNullable<EstadoDelTorneo["ronda"]>["ultimo"] = null;
  if (vista && situacion && (situacion.tandas > 0 || situacion.subrondasJugadas > 0)) {
    const esDesempate = situacion.tandas > 0;
    const subronda = esDesempate ? situacion.tandas : situacion.subrondasJugadas;
    const combates = vista.combates.filter(
      (combate) => combate.esDesempate === esDesempate && combate.subronda === subronda,
    );
    const registros = opciones.conRegistros
      ? await registrosDe(combates.map((combate) => combate.id))
      : new Map();
    ultimo = {
      esDesempate,
      subronda,
      combates: combates.map(({ id, orden, a, b, resultado, vidaA, vidaB, vidaInicial, turnos, semilla }) => ({
        id,
        orden,
        a,
        b,
        resultado,
        vidaA,
        vidaB,
        vidaInicial,
        turnos,
        semilla,
        ...(registros.has(id) ? { registro: registros.get(id) } : {}),
      })),
    };
  }

  const clasificados =
    hayTorneo && esFaseDeBonus(fase) ? await participantesDe(rondaTras(fase, congelados.length)) : null;
  const ranking = hayTorneo && fase === "premios" ? await rankingDelTorneo(congelados.length) : null;

  // Hasta cerrar el mercado, la fase siguiente no depende de cuántos equipos haya.
  const proxima = siguienteFase(fase, congelados.length);
  let siguiente: Siguiente = proxima ? { accion: "fase", fase: proxima } : null;
  let mensaje: string;
  if (situacion && rondaDeFase(fase) !== null) {
    if (!situacion.completa) {
      siguiente = { accion: "subronda", subronda: situacion.subrondasJugadas + 1 };
      mensaje =
        situacion.subrondasJugadas === 0
          ? `⚔️ ${nombreFase}: todavía no se ha jugado ninguna subronda.`
          : `⚔️ ${nombreFase}: subronda ${situacion.subrondasJugadas} de ${situacion.totalSubrondas}.`;
    } else if (situacion.pendientes.length > 0) {
      siguiente = { accion: "desempate", tanda: situacion.tandas + 1 };
      mensaje = `⚔️ ${nombreFase}: hay un empate por resolver con un desempate.`;
    } else {
      mensaje = `⚔️ ${nombreFase}: ronda terminada.`;
    }
  } else if (clasificados) {
    mensaje =
      `🎁 ${nombreFase}: los ${clasificados.length} clasificados reparten ` +
      `${PUNTOS_EXTRA_POR_RONDA} puntos extra.`;
  } else if (fase === "premios") {
    mensaje = ranking ? `🏆 Premios: gana «${nombreDe(ranking[0])}».` : "🏆 Premios.";
  } else if (fase === "mercado_cerrado") {
    mensaje = `🔒 Mercado cerrado: ${cuantos(congelados.length, "gladiador listo", "gladiadores listos")} para el torneo.`;
  } else if (fase === "entrenamiento") {
    mensaje = "🏋️ Entrenamiento: los equipos preparan su gladiador.";
  } else {
    mensaje = `⏳ ${nombreFase}: todavía no ha empezado el entrenamiento.`;
  }

  return {
    fase,
    nombreFase,
    plan: hayTorneo ? planDelTorneo(congelados.length) : [],
    gladiadores,
    ronda: situacion && {
      ronda: situacion.ronda,
      participantes: situacion.ids,
      totalSubrondas: situacion.totalSubrondas,
      subrondasJugadas: situacion.subrondasJugadas,
      completa: situacion.completa,
      plazas: situacion.plazas === "todas" ? null : situacion.plazas,
      clasificacion: situacion.clasificacion.map(({ id, ...fila }) => ({ equipoId: id, ...fila })),
      desempatesPendientes: situacion.pendientes,
      tandasDeDesempate: situacion.tandas,
      ultimo,
    },
    puntosExtra: clasificados && {
      porRepartir: PUNTOS_EXTRA_POR_RONDA,
      clasificados,
      repartidos: extras
        .filter((extra) => extra.fase === fase)
        .map(({ equipoId, puntos, automatico }) => ({ equipoId, puntos, automatico })),
    },
    ranking,
    siguiente,
    mensaje,
  };
}

/** `GET /api/admin/torneo`: el torneo para el panel de admin, sin los registros de los combates. */
export async function verTorneoDeAdmin(peticion: Request): Promise<Response> {
  const sinAdmin = sinSesionDeAdmin(peticion);
  if (sinAdmin) return sinAdmin;
  return respuesta(200, { ...(await estadoDelTorneo({ conRegistros: false })) });
}

/**
 * `GET /api/arena/subronda`: lo mismo y, además, el registro turno a turno de los combates
 * de la última subronda (o del último desempate), para animarlos en el proyector.
 */
export async function verArena(peticion: Request): Promise<Response> {
  const sinAdmin = sinSesionDeAdmin(peticion);
  if (sinAdmin) return sinAdmin;
  return respuesta(200, { ...(await estadoDelTorneo({ conRegistros: true })) });
}

/** `GET /api/equipo/torneo`: el torneo visto por un equipo, con lo suyo de los puntos extra. */
export async function verTorneoDeEquipo(peticion: Request): Promise<Response> {
  const equipo = await equipoDeSesion(peticion);
  if (equipo instanceof Response) {
    return equipo;
  }
  const estado = await estadoDelTorneo({ conRegistros: false });
  const clasificado = estado.puntosExtra?.clasificados.includes(equipo.id) ?? false;
  const repartido = estado.puntosExtra?.repartidos.find((extra) => extra.equipoId === equipo.id);
  return respuesta(200, {
    ...estado,
    // Qué toca hacer ahora es cosa del admin: al equipo no se le manda.
    siguiente: undefined,
    equipoId: equipo.id,
    misPuntosExtra: { clasificado, puedeRepartir: clasificado, puntos: repartido?.puntos ?? null },
  });
}
