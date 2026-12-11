import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/**
 * Tests de integración: necesitan la Supabase local en marcha (`pnpm supabase start`).
 * Se ejecutan con `pnpm test:integracion`, aparte de los unitarios.
 */
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    include: ["integracion/**/*.test.ts"],
    setupFiles: ["integracion/preparar.ts"],
    // Todos los archivos comparten la misma base de datos: de uno en uno.
    fileParallelism: false,
    testTimeout: 20_000,
  },
});
