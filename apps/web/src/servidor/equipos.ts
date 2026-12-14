import {
  cifrarCodigo,
  descifrarCodigo,
  esCodigoValido,
  generarCodigo,
  hashDeCodigo,
  normalizarCodigo,
} from "./codigo-equipo";
import { secretoDeSesion } from "./entorno";
import { crearLimiteDeIntentos } from "./limite-intentos";
import { db } from "./supabase";

export interface Equipo {
  id: string;
  nombre: string;
}

/** Código de Postgres para «valor repetido». */
const REPETIDO = "23505";

/**
 * Códigos incorrectos por dirección IP, para la entrada de la web y la API del notebook.
 * El umbral es alto porque toda la clase comparte la IP de la universidad.
 */
export const limiteDeCodigos = crearLimiteDeIntentos({ maximo: 30, ventanaMs: 5 * 60 * 1000 });

/** Busca el equipo de un código tal como lo ha escrito el alumno. `null` si no existe. */
export async function equipoPorCodigo(codigoEscrito: string | null | undefined): Promise<Equipo | null> {
  const codigo = normalizarCodigo(codigoEscrito ?? "");
  if (!esCodigoValido(codigo)) {
    return null;
  }
  const { data, error } = await db()
    .from("equipos")
    .select("id, nombre")
    .eq("codigo_hash", hashDeCodigo(codigo, secretoDeSesion()))
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

export type ResultadoDeCodigo =
  | { ok: true; equipo: Equipo }
  | { ok: false; motivo: "bloqueado" | "no_existe" };

/**
 * Busca el equipo de un código contando los fallos de cada dirección: si desde una
 * dirección llegan demasiados códigos incorrectos, deja de comprobarlos un rato.
 */
export async function comprobarCodigo(
  codigoEscrito: string | null | undefined,
  direccion: string,
  ahora: number = Date.now(),
): Promise<ResultadoDeCodigo> {
  if (limiteDeCodigos.bloqueado(direccion, ahora)) {
    return { ok: false, motivo: "bloqueado" };
  }
  const equipo = await equipoPorCodigo(codigoEscrito);
  if (!equipo) {
    limiteDeCodigos.apuntarFallo(direccion, ahora);
    return { ok: false, motivo: "no_existe" };
  }
  return { ok: true, equipo };
}

/** Mensaje cuando una dirección ha fallado demasiados códigos. */
export const MENSAJE_DEMASIADOS_INTENTOS =
  "⏳ Demasiados intentos con códigos incorrectos. Espera unos minutos y vuelve a probar.";

export async function equipoPorId(id: string): Promise<Equipo | null> {
  const { data, error } = await db().from("equipos").select("id, nombre").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

/** Ya hay un equipo con ese nombre. */
export class NombreRepetido extends Error {
  constructor(nombre: string) {
    super(`Ya hay un equipo que se llama «${nombre}».`);
  }
}

/** El hash, para entrar, y el código cifrado, para que el admin lo pueda volver a ver. */
function columnasDelCodigo(codigo: string) {
  const secreto = secretoDeSesion();
  return { codigo_hash: hashDeCodigo(codigo, secreto), codigo_cifrado: cifrarCodigo(codigo, secreto) };
}

/** El código de un equipo para el admin. `null` si se creó antes de guardarlo cifrado. */
export function codigoDelEquipo(codigoCifrado: string | null): string | null {
  return codigoCifrado ? descifrarCodigo(codigoCifrado, secretoDeSesion()) : null;
}

/** Crea un equipo con un código nuevo. */
export async function crearEquipo(nombre: string): Promise<Equipo & { codigo: string }> {
  for (let intento = 0; intento < 5; intento++) {
    const codigo = generarCodigo();
    const { data, error } = await db()
      .from("equipos")
      .insert({ nombre: nombre.trim(), ...columnasDelCodigo(codigo) })
      .select("id, nombre")
      .single();
    if (!error) {
      return { ...data, codigo };
    }
    if (error.code !== REPETIDO) {
      throw new Error(error.message);
    }
    // Si lo repetido es el código (coincide con el de otro equipo), se prueba con otro.
    if (!error.message.includes("codigo_hash")) {
      throw new NombreRepetido(nombre.trim());
    }
  }
  throw new Error("No se ha podido generar un código de equipo libre.");
}

/**
 * Da un código nuevo a un equipo; el anterior deja de valer. Sirve cuando un código se ha
 * filtrado o el equipo es anterior a guardar el código cifrado. `null` si el equipo no existe.
 */
export async function cambiarCodigo(equipoId: string): Promise<(Equipo & { codigo: string }) | null> {
  for (let intento = 0; intento < 5; intento++) {
    const codigo = generarCodigo();
    const { data, error } = await db()
      .from("equipos")
      .update(columnasDelCodigo(codigo))
      .eq("id", equipoId)
      .select("id, nombre")
      .maybeSingle();
    if (!error) {
      return data ? { ...data, codigo } : null;
    }
    if (error.code !== REPETIDO) {
      throw new Error(error.message);
    }
  }
  throw new Error("No se ha podido generar un código de equipo libre.");
}
