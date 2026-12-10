import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const opciones = { auth: { persistSession: false, autoRefreshToken: false } };

/** Cliente como el del navegador: solo con la clave pública. */
export function clientePublico(): SupabaseClient {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "",
    opciones,
  );
}

/** Cliente como el del servidor: con la clave secreta. */
export function clienteSecreto(): SupabaseClient {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    process.env.SUPABASE_SECRET_KEY ?? "",
    opciones,
  );
}

/** Deja la base de datos como recién creada: sin equipos (ni nada que cuelgue de ellos) y en la fase inicial. */
export async function vaciarBaseDeDatos(): Promise<void> {
  const db = clienteSecreto();
  const borrado = await db.from("equipos").delete().not("id", "is", null);
  if (borrado.error) throw new Error(borrado.error.message);
  const estado = await db
    .from("torneo_estado")
    .update({ fase: "preparacion", ronda: null, subronda: null })
    .eq("id", true);
  if (estado.error) throw new Error(estado.error.message);
}
