/**
 * Lectura y escritura de las tablas del torneo. Aquí no hay reglas: solo se traducen las
 * filas de la base de datos a lo que usa el resto del servidor.
 */
import type {
  Arma,
  Armadura,
  ModeloJson,
  Puntos,
  RegistroCombate,
  ResultadoCombate,
  Ronda,
} from "@coliseo/motor";
import type { Fase } from "./fases";
import { db } from "./supabase";

/** El gladiador de un equipo tal como quedó al cerrar el mercado. */
export interface Congelado {
  equipoId: string;
  /** Nombre del equipo. */
  equipo: string;
  /** Nombre del gladiador. */
  nombre: string;
  color1: string;
  color2: string;
  grito: string;
  arma: Arma;
  armadura: Armadura;
  /** Puntos repartidos en la forja, sin los puntos extra de pasar de ronda. */
  puntos: Puntos;
  modelo: { numero: number | null; nombre: string };
  /** El equipo no había forjado: lleva la forja por defecto. */
  forjaPorDefecto: boolean;
  /** El equipo no había enviado ningún modelo: juega con el de por defecto. */
  modeloPorDefecto: boolean;
}

interface FilaCongelado {
  equipo_id: string;
  nombre: string;
  color_1: string;
  color_2: string;
  grito: string;
  arma: Arma;
  armadura: Armadura;
  puntos_fuerza: number;
  puntos_velocidad: number;
  puntos_defensa: number;
  modelo_numero: number | null;
  modelo_nombre: string;
  forja_por_defecto: boolean;
  modelo_por_defecto: boolean;
}

const COLUMNAS_CONGELADO =
  "equipo_id, nombre, color_1, color_2, grito, arma, armadura, puntos_fuerza, puntos_velocidad, " +
  "puntos_defensa, modelo_numero, modelo_nombre, forja_por_defecto, modelo_por_defecto";

/** Cuántos equipos hay. */
export async function cuantosEquipos(): Promise<number> {
  const { count, error } = await db().from("equipos").select("id", { count: "exact", head: true });
  if (error) throw new Error(error.message);
  return count ?? 0;
}

/**
 * Los gladiadores congelados, en el orden en que se crearon sus equipos. No trae el JSON
 * de los modelos, que pesa: para luchar se pide con `modelosCongelados`.
 */
export async function gladiadoresCongelados(): Promise<Congelado[]> {
  const [equipos, congelados] = await Promise.all([
    db()
      .from("equipos")
      .select("id, nombre")
      .order("creado_en")
      .order("id")
      .overrideTypes<{ id: string; nombre: string }[]>(),
    db().from("gladiadores_congelados").select(COLUMNAS_CONGELADO).overrideTypes<FilaCongelado[]>(),
  ]);
  if (equipos.error) throw new Error(equipos.error.message);
  if (congelados.error) throw new Error(congelados.error.message);

  const porEquipo = new Map(congelados.data.map((fila) => [fila.equipo_id, fila]));
  return equipos.data.flatMap((equipo) => {
    const fila = porEquipo.get(equipo.id);
    if (!fila) {
      return [];
    }
    return [
      {
        equipoId: equipo.id,
        equipo: equipo.nombre,
        nombre: fila.nombre,
        color1: fila.color_1,
        color2: fila.color_2,
        grito: fila.grito,
        arma: fila.arma,
        armadura: fila.armadura,
        puntos: {
          fuerza: fila.puntos_fuerza,
          velocidad: fila.puntos_velocidad,
          defensa: fila.puntos_defensa,
        },
        modelo: { numero: fila.modelo_numero, nombre: fila.modelo_nombre },
        forjaPorDefecto: fila.forja_por_defecto,
        modeloPorDefecto: fila.modelo_por_defecto,
      },
    ];
  });
}

/** El modelo con el que juega cada uno de esos equipos. */
export async function modelosCongelados(equipoIds: readonly string[]): Promise<Map<string, ModeloJson>> {
  const { data, error } = await db()
    .from("gladiadores_congelados")
    .select("equipo_id, modelo_json")
    .in("equipo_id", [...equipoIds])
    .overrideTypes<{ equipo_id: string; modelo_json: ModeloJson }[]>();
  if (error) throw new Error(error.message);
  return new Map(data.map((fila) => [fila.equipo_id, fila.modelo_json]));
}

/** Los equipos que juegan esa ronda, en su orden de entrada. */
export async function participantesDe(ronda: Ronda): Promise<string[]> {
  const { data, error } = await db()
    .from("torneo_participantes")
    .select("equipo_id")
    .eq("ronda", ronda)
    .order("orden")
    .overrideTypes<{ equipo_id: string }[]>();
  if (error) throw new Error(error.message);
  return data.map((fila) => fila.equipo_id);
}

/** Un combate del torneo ya jugado. */
export interface Combate {
  id: string;
  ronda: Ronda;
  esDesempate: boolean;
  /** Número de subronda; en los desempates, número de tanda. */
  subronda: number;
  /** Posición del combate dentro de su subronda. */
  orden: number;
  a: string;
  /** `null` = el león. */
  b: string | null;
  semilla: number;
  /** Vida con la que empieza un gladiador (el león, 1,5 veces más). */
  vidaInicial: number;
  resultado: ResultadoCombate;
  vidaA: number;
  vidaB: number;
  turnos: number;
  /** Solo si se pide: pesa. */
  registro?: RegistroCombate;
}

interface FilaCombate {
  id: string;
  ronda: Ronda;
  es_desempate: boolean;
  subronda: number;
  orden: number;
  equipo_a: string;
  equipo_b: string | null;
  semilla: number;
  vida_inicial: number;
  resultado: ResultadoCombate;
  vida_a: number;
  vida_b: number;
  turnos: number;
  registro?: RegistroCombate;
}

const COLUMNAS_COMBATE =
  "id, ronda, es_desempate, subronda, orden, equipo_a, equipo_b, semilla, vida_inicial, resultado, vida_a, vida_b, turnos";

function combateDe(fila: FilaCombate): Combate {
  return {
    id: fila.id,
    ronda: fila.ronda,
    esDesempate: fila.es_desempate,
    subronda: fila.subronda,
    orden: fila.orden,
    a: fila.equipo_a,
    b: fila.equipo_b,
    semilla: fila.semilla,
    vidaInicial: fila.vida_inicial,
    resultado: fila.resultado,
    vidaA: fila.vida_a,
    vidaB: fila.vida_b,
    turnos: fila.turnos,
    ...(fila.registro ? { registro: fila.registro } : {}),
  };
}

/** Los combates de una ronda, sin registro: primero las subrondas y después los desempates, en orden. */
export async function combatesDe(ronda: Ronda): Promise<Combate[]> {
  const { data, error } = await db()
    .from("torneo_combates")
    .select(COLUMNAS_COMBATE)
    .eq("ronda", ronda)
    .order("es_desempate")
    .order("subronda")
    .order("orden")
    .overrideTypes<FilaCombate[]>();
  if (error) throw new Error(error.message);
  return data.map(combateDe);
}

/** Los registros turno a turno de esos combates, por id. */
export async function registrosDe(combateIds: readonly string[]): Promise<Map<string, RegistroCombate>> {
  if (combateIds.length === 0) {
    return new Map();
  }
  const { data, error } = await db()
    .from("torneo_combates")
    .select("id, registro")
    .in("id", [...combateIds])
    .overrideTypes<{ id: string; registro: RegistroCombate }[]>();
  if (error) throw new Error(error.message);
  return new Map(data.map((fila) => [fila.id, fila.registro]));
}

/** Un combate recién simulado, listo para guardar. */
export type CombateNuevo = Omit<Combate, "id" | "registro"> & { registro: RegistroCombate };

/**
 * Guarda de una vez todos los combates de una subronda (o de una tanda de desempate).
 * Devuelve `false` si esa subronda ya estaba guardada: no se juega dos veces.
 */
export async function guardarCombates(combates: readonly CombateNuevo[]): Promise<boolean> {
  const { error } = await db()
    .from("torneo_combates")
    .insert(
      combates.map((combate) => ({
        ronda: combate.ronda,
        es_desempate: combate.esDesempate,
        subronda: combate.subronda,
        orden: combate.orden,
        equipo_a: combate.a,
        equipo_b: combate.b,
        semilla: combate.semilla,
        vida_inicial: combate.vidaInicial,
        resultado: combate.resultado,
        vida_a: combate.vidaA,
        vida_b: combate.vidaB,
        turnos: combate.turnos,
        registro: combate.registro,
      })),
    );
  if (!error) {
    return true;
  }
  if (error.code === "23505") {
    return false;
  }
  throw new Error(error.message);
}

export type FaseDeBonus = Extract<Fase, "bonus_1" | "bonus_2">;

/** Los puntos extra que un equipo ha repartido (o se le han repartido) al pasar de ronda. */
export interface PuntosExtra {
  equipoId: string;
  fase: FaseDeBonus;
  puntos: Puntos;
  /** No los repartió a tiempo y se repartieron solos. */
  automatico: boolean;
}

/** Todos los puntos extra repartidos hasta ahora. */
export async function puntosExtra(): Promise<PuntosExtra[]> {
  const { data, error } = await db()
    .from("torneo_bonus")
    .select("equipo_id, fase, fuerza, velocidad, defensa, automatico")
    .overrideTypes<
      {
        equipo_id: string;
        fase: FaseDeBonus;
        fuerza: number;
        velocidad: number;
        defensa: number;
        automatico: boolean;
      }[]
    >();
  if (error) throw new Error(error.message);
  return data.map((fila) => ({
    equipoId: fila.equipo_id,
    fase: fila.fase,
    puntos: { fuerza: fila.fuerza, velocidad: fila.velocidad, defensa: fila.defensa },
    automatico: fila.automatico,
  }));
}

/**
 * Pasa de una fase a otra solo si el taller sigue en la primera, y en el mismo paso
 * apunta quién juega una ronda. Devuelve `false` si la fase ya había cambiado.
 */
export async function pasarDeFase(
  de: Fase,
  a: Fase,
  opciones: { ronda: Ronda | null; participantes?: { ronda: Ronda; ids: readonly string[] } },
): Promise<boolean> {
  const { data, error } = await db().rpc("cambiar_fase", {
    p_de: de,
    p_a: a,
    p_ronda: opciones.ronda,
    p_ronda_participantes: opciones.participantes?.ronda ?? null,
    p_participantes: opciones.participantes ? [...opciones.participantes.ids] : null,
  });
  if (error) throw new Error(error.message);
  return data === true;
}
