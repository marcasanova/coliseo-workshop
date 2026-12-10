/**
 * Sube el test oculto al almacén privado de Supabase (docs/despliegue.md §4).
 *
 *   pnpm --filter web subir-test-oculto
 *     → sube packages/dataset/salida/test_oculto.csv a la Supabase de apps/web/.env.local
 *
 *   pnpm --filter web subir-test-oculto --env .env.produccion.local --produccion
 *     → lo mismo, con las claves de otro archivo. Sin `--produccion` solo sube a la Supabase local.
 *
 *   pnpm --filter web subir-test-oculto ruta/al/archivo.csv
 *     → sube otro archivo
 *
 * El archivo se genera antes con `SEMILLA_SECRETA=… pnpm --filter dataset generar:oculto`.
 * Después de subirlo hay que pulsar «Recalcular las notas» en el panel de admin.
 * Las claves no se imprimen nunca.
 */
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { revisarTestOculto } from "../src/servidor/revisar-test-oculto";

const ALMACEN = "privado";
const POR_DEFECTO = "../../packages/dataset/salida/test_oculto.csv";

function argumentos() {
  const resto = process.argv.slice(2);
  let env = ".env.local";
  let produccion = false;
  let archivo = POR_DEFECTO;
  for (let i = 0; i < resto.length; i++) {
    const argumento = resto[i]!;
    if (argumento === "--produccion") {
      produccion = true;
    } else if (argumento === "--env") {
      const valor = resto[++i];
      if (!valor) throw new Error("Falta el archivo después de --env.");
      env = valor;
    } else if (argumento.startsWith("--")) {
      throw new Error(`No conozco la opción ${argumento}.`);
    } else {
      archivo = argumento;
    }
  }
  return { env, produccion, archivo };
}

async function subir(): Promise<void> {
  const { env, produccion, archivo } = argumentos();

  if (!existsSync(env)) {
    throw new Error(`No existe ${env}. Las claves de Supabase van en apps/web/${env}.`);
  }
  process.loadEnvFile(env);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const clave = process.env.SUPABASE_SECRET_KEY;
  if (!url || !clave) {
    throw new Error(`En ${env} faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SECRET_KEY.`);
  }

  const servidor = new URL(url).hostname;
  const esLocal = servidor === "127.0.0.1" || servidor === "localhost";
  if (!esLocal && !produccion) {
    throw new Error(`${env} apunta a ${servidor}, que no es la Supabase local. Si es lo que quieres, añade --produccion.`);
  }
  if (esLocal && produccion) {
    throw new Error(`Has puesto --produccion, pero ${env} apunta a la Supabase local.`);
  }

  const ruta = resolve(archivo);
  if (!existsSync(ruta)) {
    throw new Error(
      `No existe ${ruta}. Genéralo antes con «SEMILLA_SECRETA=… pnpm --filter dataset generar:oculto».`,
    );
  }
  const texto = readFileSync(ruta, "utf8");
  const { filas, combates } = revisarTestOculto(texto);

  const destino = process.env.TEST_OCULTO_RUTA || "test_oculto.csv";
  const { error } = await createClient(url, clave, { auth: { persistSession: false, autoRefreshToken: false } })
    .storage.from(ALMACEN)
    .upload(destino, texto, { upsert: true, contentType: "text/csv" });
  if (error) {
    throw new Error(`Supabase no ha aceptado el archivo: ${error.message}`);
  }

  console.log(`✅ Test oculto subido a ${servidor} (${ALMACEN}/${destino}): ${filas} filas de ${combates} combates.`);
  console.log("   Ahora pulsa «Recalcular las notas» en el panel de admin.");
}

subir().catch((error: unknown) => {
  console.error(`❌ ${error instanceof Error ? error.message : error}`);
  process.exitCode = 1;
});
