import { afterEach, describe, expect, it, vi } from "vitest";
import { urlDelNotebook } from "./entorno";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("urlDelNotebook", () => {
  it("devuelve el enlace de Colab", () => {
    vi.stubEnv("NOTEBOOK_URL", " https://colab.research.google.com/drive/abc123 ");
    expect(urlDelNotebook()).toBe("https://colab.research.google.com/drive/abc123");
  });

  it("sin la variable, o vacía, no hay enlace", () => {
    vi.stubEnv("NOTEBOOK_URL", "");
    expect(urlDelNotebook()).toBeNull();
    vi.stubEnv("NOTEBOOK_URL", "   ");
    expect(urlDelNotebook()).toBeNull();
  });

  it("solo vale una dirección web: nada de `javascript:` ni texto suelto", () => {
    for (const valor of ["javascript:alert(1)", "colab", "data:text/html,hola", "ftp://ejemplo.com/n.ipynb"]) {
      vi.stubEnv("NOTEBOOK_URL", valor);
      expect(urlDelNotebook(), valor).toBeNull();
    }
  });
});
