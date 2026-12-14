import { expect, test } from "@playwright/test";
import { crearEquipo, entrarComoAdmin, lanzarSubronda, ponerFase, tallerVacio } from "./ayudas";

/** La arena del proyector: se entera sola de lo que lanza el admin desde su panel. */
test.describe("Arena", () => {
  test.beforeEach(async ({ request }) => {
    await tallerVacio(request);
    for (const nombre of ["Lobos", "Hienas", "Osos", "Linces"]) {
      await crearEquipo(request, nombre);
    }
    await ponerFase(request, "entrenamiento");
    await ponerFase(request, "mercado_cerrado");
  });

  test("presenta a los gladiadores y anima cada subronda en cuanto se lanza, sin recargar", async ({ page, request }) => {
    // El proyector entra con la sesión de admin.
    await entrarComoAdmin(page.request);
    // La arena escucha por Realtime: hay que esperar a que la suscripción esté lista antes
    // de cambiar nada, o el aviso se perdería.
    const suscrita = page
      .waitForEvent("websocket", (conexion) => conexion.url().includes("/realtime/"))
      .then((conexion) =>
        conexion.waitForEvent("framereceived", {
          predicate: (trama) => String(trama.payload).includes("Subscribed to PostgreSQL"),
          timeout: 15_000,
        }),
      );
    await page.goto("/arena");

    await expect(page.getByRole("heading", { level: 1, name: "Los gladiadores" })).toBeVisible();
    for (const nombre of ["Lobos", "Hienas", "Osos", "Linces"]) {
      // Sin forjar, el gladiador lleva el nombre de su equipo.
      await expect(page.getByRole("group", { name: nombre })).toBeVisible();
    }
    await suscrita;

    // Empieza la ronda: la arena lo enseña sola, por Realtime (el sondeo de respaldo tarda 15 s).
    await ponerFase(request, "ronda_1");
    await expect(page.getByRole("heading", { level: 1, name: "Ronda 1" })).toBeVisible({ timeout: 7_000 });
    await expect(page.getByText("Luchan: Lobos, Hienas, Osos y Linces.")).toBeVisible();

    // El admin lanza la primera subronda: dos combates a la vez, y la clasificación todavía no.
    await lanzarSubronda(request, 1);
    await expect(page.getByRole("heading", { level: 1, name: /^Ronda 1 · Subronda 1 de \d+$/ })).toBeVisible({ timeout: 7_000 });
    const combates = page.getByRole("region", { name: / contra / });
    await expect(combates).toHaveCount(2);
    // Ya ha empezado: los marcadores dicen qué hace cada uno.
    await expect(combates.first().locator(".nota-accion").first()).toBeVisible({ timeout: 5_000 });
    await expect(page.getByRole("table", { name: "Clasificación" })).toHaveCount(0);

    // Al saltar los combates sale la clasificación, con los cuatro.
    await page.getByRole("button", { name: "Saltar los combates" }).click();
    await expect(page.getByRole("table", { name: "Clasificación" }).locator("tbody tr")).toHaveCount(4);
    await expect(page.getByRole("list", { name: "Resultados" }).getByRole("listitem")).toHaveCount(2);

    // La siguiente subronda vuelve a animarse desde el principio.
    await lanzarSubronda(request, 2);
    await expect(page.getByRole("heading", { level: 1, name: /^Ronda 1 · Subronda 2 de \d+$/ })).toBeVisible({ timeout: 7_000 });
    await expect(combates).toHaveCount(2);
    await expect(page.getByRole("table", { name: "Clasificación" })).toHaveCount(0);
  });
});
