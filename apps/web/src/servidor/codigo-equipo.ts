import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, randomInt } from "node:crypto";

/** Palabras de los códigos: cortas, sin tildes ni eñes, fáciles de dictar. */
const PALABRAS = [
  "LOBO", "AGUILA", "TIGRE", "OSO", "HALCON", "TORO", "ZORRO", "LINCE", "BUHO", "COBRA",
  "PUMA", "GALLO", "CIERVO", "JABALI", "CUERVO", "DELFIN", "GRIFO", "FENIX", "DRAGON", "TITAN",
  "CESAR", "ROMA", "TRUENO", "RAYO", "FUEGO", "ACERO", "BRONCE", "LAUREL", "ESCUDO", "CASCO",
  "ARENA", "GLORIA", "HONOR", "LEGION", "SENADO", "VOLCAN", "COMETA", "PANTERA", "BISONTE", "ORCA",
] as const;

const FORMATO = /^[A-Z]{3,8}-\d{4}$/;

/** Código nuevo con el formato `PALABRA-NNNN` (p. ej. `LOBO-7342`). */
export function generarCodigo(): string {
  const palabra = PALABRAS[randomInt(PALABRAS.length)] ?? PALABRAS[0];
  const numero = String(randomInt(10_000)).padStart(4, "0");
  return `${palabra}-${numero}`;
}

/** Quita espacios y pasa a mayúsculas lo que ha tecleado el alumno. */
export function normalizarCodigo(texto: string): string {
  return texto.trim().toUpperCase();
}

export function esCodigoValido(codigo: string): boolean {
  return FORMATO.test(codigo);
}

/**
 * Hash con el que se guarda y se busca el código en la base de datos.
 * Es un HMAC con el secreto del servidor: los códigos son cortos y, sin el secreto,
 * el hash no se puede adivinar probando combinaciones.
 */
export function hashDeCodigo(codigo: string, secreto: string): string {
  if (!secreto) {
    throw new Error("Falta el secreto para calcular el hash del código de equipo.");
  }
  return createHmac("sha256", secreto).update(`codigo-equipo:${codigo}`).digest("hex");
}

function claveDeCifrado(secreto: string): Buffer {
  if (!secreto) {
    throw new Error("Falta el secreto para cifrar el código de equipo.");
  }
  return createHash("sha256").update(`codigo-cifrado:${secreto}`).digest();
}

/**
 * El código cifrado (AES-256-GCM) que se guarda junto al hash para que el admin lo pueda
 * volver a ver. Sin el secreto del servidor no se puede leer.
 */
export function cifrarCodigo(codigo: string, secreto: string): string {
  const iv = randomBytes(12);
  const cifrador = createCipheriv("aes-256-gcm", claveDeCifrado(secreto), iv);
  const datos = Buffer.concat([cifrador.update(codigo, "utf8"), cifrador.final()]);
  return [iv, cifrador.getAuthTag(), datos].map((parte) => parte.toString("base64url")).join(".");
}

/** El código de un texto de `cifrarCodigo`. `null` si está roto o es de otro secreto. */
export function descifrarCodigo(cifrado: string, secreto: string): string | null {
  const [iv, etiqueta, datos, ...resto] = cifrado.split(".");
  if (!iv || !etiqueta || !datos || resto.length > 0) {
    return null;
  }
  try {
    const descifrador = createDecipheriv("aes-256-gcm", claveDeCifrado(secreto), Buffer.from(iv, "base64url"));
    descifrador.setAuthTag(Buffer.from(etiqueta, "base64url"));
    return Buffer.concat([descifrador.update(Buffer.from(datos, "base64url")), descifrador.final()]).toString("utf8");
  } catch {
    return null;
  }
}
