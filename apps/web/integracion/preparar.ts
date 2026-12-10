import { existsSync } from "node:fs";
import { hashDeContrasena } from "@/servidor/admin";

// Las claves de la Supabase local están en .env.local (en la CI llegan como variables de entorno).
if (existsSync(".env.local")) {
  process.loadEnvFile(".env.local");
}

for (const variable of [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  "SUPABASE_SECRET_KEY",
]) {
  if (!process.env[variable]) {
    throw new Error(
      `Falta la variable ${variable}. Arranca Supabase con «pnpm supabase start» y copia las claves a apps/web/.env.local.`,
    );
  }
}

// Secreto fijo para los tests: no es el de ningún entorno real.
process.env.SESSION_SECRET = "secreto-solo-para-los-tests-de-integracion-0123456789";
// Contraseña de admin de los tests (la misma que CONTRASENA_ADMIN en ayudas.ts).
process.env.ADMIN_PASSWORD_HASH = hashDeContrasena("contraseña-de-prueba");

const url = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "");
if (url.hostname !== "127.0.0.1" && url.hostname !== "localhost") {
  // Estos tests borran datos: nunca contra un proyecto de verdad.
  throw new Error("Los tests de integración solo se ejecutan contra la Supabase local.");
}
