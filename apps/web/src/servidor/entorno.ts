/** Variables de entorno del servidor. Fallan con un mensaje claro si falta alguna. */

function obligatoria(nombre: string): string {
  const valor = process.env[nombre];
  if (!valor) {
    throw new Error(`Falta la variable de entorno ${nombre}. Mira apps/web/.env.example.`);
  }
  return valor;
}

/** Secreto con el que se firman las sesiones y se calcula el hash de los códigos de equipo. */
export function secretoDeSesion(): string {
  const secreto = obligatoria("SESSION_SECRET");
  if (secreto.length < 32) {
    throw new Error("SESSION_SECRET tiene que tener al menos 32 caracteres.");
  }
  return secreto;
}

export function urlDeSupabase(): string {
  return obligatoria("NEXT_PUBLIC_SUPABASE_URL");
}

/** Clave secreta de Supabase: acceso total a los datos. Nunca sale del servidor. */
export function claveSecretaDeSupabase(): string {
  return obligatoria("SUPABASE_SECRET_KEY");
}

/** Ruta del test oculto dentro del almacén privado. */
export function rutaDelTestOculto(): string {
  return process.env.TEST_OCULTO_RUTA || "test_oculto.csv";
}

/** En producción las cookies llevan `Secure`. */
export function esProduccion(): boolean {
  return process.env.NODE_ENV === "production";
}
