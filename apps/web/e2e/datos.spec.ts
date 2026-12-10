import { expect, test } from "@playwright/test";

/** El CSV de combates que el notebook lee desde la web (docs/contratos.md §1). */
test.describe("Datos", () => {
  test("la web publica el CSV de combates, sin pedir sesión", async ({ request }) => {
    const respuesta = await request.get("/datos/combates_coliseo.csv");

    expect(respuesta.status()).toBe(200);
    expect(respuesta.headers()["content-type"]).toContain("text/csv");

    const lineas = (await respuesta.text()).trimEnd().split("\n");
    const columnas = lineas[0]!.split(",");
    expect(columnas).toHaveLength(26);
    expect(columnas.slice(0, 3)).toEqual(["id_combate", "turno", "arena"]);
    expect(columnas.slice(-3)).toEqual(["mi_accion", "accion_rival", "resultado_combate"]);
    // Unos 1.000 combates: decenas de miles de turnos.
    expect(lineas.length).toBeGreaterThan(40_000);
  });
});
