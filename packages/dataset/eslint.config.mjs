import { defineConfig } from "eslint/config";
import tseslint from "typescript-eslint";

export default defineConfig([
  ...tseslint.configs.recommended,
  {
    // El dataset tiene que ser reproducible: todo el azar sale del generador con semilla del motor.
    files: ["src/**/*.ts"],
    rules: {
      "no-restricted-properties": [
        "error",
        {
          object: "Math",
          property: "random",
          message: "Usa crearAzar de @coliseo/motor.",
        },
      ],
    },
  },
]);
