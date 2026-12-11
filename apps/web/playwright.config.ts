import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";
import { CONTRASENA_ADMIN, NOTEBOOK_URL } from "./e2e/constantes";
import { hashDeContrasena } from "./src/servidor/admin";

/**
 * Tests e2e: un navegador de verdad contra la web compilada (`next build` + `next start`)
 * y la Supabase local (`pnpm supabase start`). Se ejecutan con `pnpm test:e2e`.
 * Borran los datos del taller: solo se ejecutan contra la Supabase local.
 */
const PUERTO = 3210;

// Las claves de la Supabase local están en .env.local (en la CI llegan como variables de entorno).
if (existsSync(".env.local")) {
  process.loadEnvFile(".env.local");
}
const supabase = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://sin-configurar.invalid");
if (supabase.hostname !== "127.0.0.1" && supabase.hostname !== "localhost") {
  throw new Error(
    "Los tests e2e solo se ejecutan contra la Supabase local. Arranca Supabase con «pnpm supabase start» y copia las claves a apps/web/.env.local.",
  );
}

export default defineConfig({
  testDir: "e2e",
  // Todos los tests comparten la misma base de datos: de uno en uno.
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: {
    baseURL: `http://localhost:${PUERTO}`,
    locale: "es-ES",
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `pnpm exec next build --webpack && pnpm exec next start --port ${PUERTO}`,
    url: `http://localhost:${PUERTO}`,
    reuseExistingServer: false,
    timeout: 180_000,
    env: {
      // Valores solo para estos tests: no son los de ningún entorno real.
      SESSION_SECRET: "secreto-solo-para-los-tests-e2e-0123456789abcdef",
      ADMIN_PASSWORD_HASH: hashDeContrasena(CONTRASENA_ADMIN),
      NOTEBOOK_URL,
    },
  },
});
