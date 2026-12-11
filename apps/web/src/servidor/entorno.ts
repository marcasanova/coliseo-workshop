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

/**
 * Enlace de Colab al notebook del taller (`NOTEBOOK_URL`). `null` si no está puesto o no
 * es una dirección web: el panel lo dice en vez de enseñar un botón roto.
 */
export function urlDelNotebook(): string | null {
  const valor = process.env.NOTEBOOK_URL?.trim();
  if (!valor) {
    return null;
  }
  try {
    const url = new URL(valor);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

/** En producción las cookies llevan `Secure`. */
export function esProduccion(): boolean {
  return process.env.NODE_ENV === "production";
}
