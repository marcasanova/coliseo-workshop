import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { claveSecretaDeSupabase, urlDeSupabase } from "./entorno";

let cliente: SupabaseClient | undefined;

/**
 * Cliente de Supabase del servidor, con la clave secreta: se salta RLS y lo puede todo.
 * Solo se usa desde los route handlers, que son los que comprueban quién pide qué.
 */
export function db(): SupabaseClient {
  cliente ??= createClient(urlDeSupabase(), claveSecretaDeSupabase(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return cliente;
}
