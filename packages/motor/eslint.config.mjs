import { defineConfig } from "eslint/config";
import tseslint from "typescript-eslint";

export default defineConfig([
  ...tseslint.configs.recommended,
  {
    // El motor es determinista: sin azar del sistema ni fechas (docs/motor.md §1).
    files: ["src/**/*.ts"],
    rules: {
      "no-restricted-properties": [
        "error",
        {
          object: "Math",
          property: "random",
          message: "Usa el generador con semilla de azar.ts.",
        },
      ],
      "no-restricted-globals": [
        "error",
        { name: "Date", message: "El motor no usa fechas." },
      ],
    },
  },
]);
