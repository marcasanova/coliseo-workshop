import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

const BYTES_SAL = 16;
const BYTES_HASH = 64;

/**
 * Hash de la contraseña de admin, para guardarlo en `ADMIN_PASSWORD_HASH`.
 * Formato: `scrypt:<sal en hex>:<hash en hex>`. Va separado con `:` y no con `$` para
 * poder pegarlo tal cual en un archivo `.env`: Next.js expande los `$`.
 */
export function hashDeContrasena(contrasena: string): string {
  if (!contrasena) {
    throw new Error("La contraseña no puede estar vacía.");
  }
  const sal = randomBytes(BYTES_SAL);
  const hash = scryptSync(contrasena, sal, BYTES_HASH);
  return `scrypt:${sal.toString("hex")}:${hash.toString("hex")}`;
}

/** Comprueba la contraseña contra el hash configurado. Sin hash válido, nunca entra nadie. */
export function verificarContrasena(contrasena: string, hashGuardado: string | undefined): boolean {
  const [algoritmo, salHex, hashHex] = (hashGuardado ?? "").split(":");
  if (algoritmo !== "scrypt" || !salHex || !hashHex) {
    return false;
  }
  const sal = Buffer.from(salHex, "hex");
  const esperado = Buffer.from(hashHex, "hex");
  if (sal.length !== BYTES_SAL || esperado.length !== BYTES_HASH) {
    return false;
  }
  const calculado = scryptSync(contrasena, sal, BYTES_HASH);
  return timingSafeEqual(calculado, esperado);
}
