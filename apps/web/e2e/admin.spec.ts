import { expect, test, type Page } from "@playwright/test";
import { aceptarPreguntas, avisoDe, errorDe, tallerVacio } from "./ayudas";
import { CONTRASENA_ADMIN } from "./constantes";

async function entrar(pagina: Page) {
  await pagina.goto("/admin");
  await expect(pagina).toHaveURL("/admin/entrar");
  await pagina.getByLabel("Contraseña de admin").fill(CONTRASENA_ADMIN);
  await pagina.getByRole("button", { name: "Entrar" }).click();
  await expect(pagina.getByRole("heading", { level: 1, name: "Panel de admin" })).toBeVisible();
}

const fase = (pagina: Page) => pagina.locator("main section").first().locator("strong");
const filasDe = (pagina: Page, tabla: string) => pagina.getByRole("table", { name: tabla }).locator("tbody tr");

async function crearEquipo(pagina: Page, nombre: string) {
  await pagina.getByLabel("Nombre del equipo nuevo").fill(nombre);
  await pagina.getByRole("button", { name: "Crear equipo" }).click();
  await expect(avisoDe(pagina)).toContainText(`Equipo «${nombre}» creado. Su código es `);
}

/** El recorrido de los profes: de crear los equipos a dar los premios, solo con el panel. */
test.describe("Admin", () => {
  test.beforeEach(async ({ request, page }) => {
    await tallerVacio(request);
    aceptarPreguntas(page);
  });

  test("sin la contraseña no se entra al panel ni a la arena", async ({ page }) => {
    await page.goto("/arena");
    await expect(page).toHaveURL("/admin/entrar");

    await page.getByLabel("Contraseña de admin").fill("no-es-esta");
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(errorDe(page)).toHaveText("❌ Contraseña incorrecta.");
    await expect(page).toHaveURL("/admin/entrar");
  });

  test("crea los equipos, enseña sus códigos y saca la hoja para imprimir", async ({ page }) => {
    await entrar(page);
    await expect(page.getByText("Todavía no hay equipos.")).toBeVisible();
    await expect(
      page.getByRole("navigation").getByRole("link", { name: "Pantalla del proyector", exact: true }),
    ).toHaveAttribute("href", "/arena");

    await crearEquipo(page, "Lobos");
    await crearEquipo(page, "Hienas");
    await expect(filasDe(page, "Equipos")).toHaveCount(2);
    // El código sale oculto, por si se proyecta el panel: se ve al pulsar «Ver».
    await expect(filasDe(page, "Equipos").first().locator("code")).toHaveCount(0);
    await page.getByRole("button", { name: "Ver el código de Lobos" }).click();
    const codigo = await filasDe(page, "Equipos").first().locator("code").innerText();
    expect(codigo).toMatch(/\S{6,}/);

    // El código lo guarda el servidor: sigue ahí al recargar, sin depender del navegador.
    await page.evaluate(() => window.localStorage.clear());
    await page.reload();
    await page.getByRole("button", { name: "Ver el código de Lobos" }).click();
    await expect(filasDe(page, "Equipos").first().locator("code")).toHaveText(codigo);
    await expect(page.getByRole("button", { name: "Copiar el código de Lobos" })).toBeVisible();

    // Un nombre repetido no se puede.
    await page.getByLabel("Nombre del equipo nuevo").fill("Lobos");
    await page.getByRole("button", { name: "Crear equipo" }).click();
    await expect(errorDe(page)).toBeVisible();
    await expect(filasDe(page, "Equipos")).toHaveCount(2);

    // La hoja de códigos tiene una tarjeta por equipo, con el mismo código.
    await page.getByRole("navigation").getByRole("link", { name: "Hoja de códigos" }).click();
    const tarjetas = page.getByRole("list", { name: "Códigos de los equipos" }).getByRole("listitem");
    await expect(tarjetas).toHaveCount(2);
    await expect(tarjetas.first()).toContainText("Equipo Lobos");
    await expect(tarjetas.first()).toContainText(codigo);

    // Con el código de la hoja se entra como equipo.
    await page.getByRole("button", { name: "Salir" }).click();
    await expect(page).toHaveURL("/admin/entrar");
    await page.goto("/");
    await page.getByLabel("Código de equipo").fill(codigo);
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Equipo Lobos" })).toBeVisible();
  });

  test("da un código nuevo y borra un equipo", async ({ page }) => {
    await entrar(page);
    await crearEquipo(page, "Lobos");
    await crearEquipo(page, "Hienas");
    const celda = filasDe(page, "Equipos").first().locator("code");
    await page.getByRole("button", { name: "Ver el código de Lobos" }).click();
    const viejo = await celda.innerText();

    await page.getByRole("button", { name: "Código nuevo para Lobos" }).click();
    await expect(avisoDe(page)).toContainText("Código nuevo de «Lobos»");
    // El código nuevo vuelve a salir oculto.
    await page.getByRole("button", { name: "Ver el código de Lobos" }).click();
    await expect(celda).not.toHaveText(viejo);

    await page.getByRole("button", { name: "Borrar el equipo Hienas" }).click();
    await expect(avisoDe(page)).toHaveText("🗑️ Equipo «Hienas» borrado.");
    await expect(filasDe(page, "Equipos")).toHaveCount(1);
  });

  test("lleva el taller entero con el botón único, de la preparación a los premios, y lo reinicia", async ({ page }) => {
    test.setTimeout(120_000);
    await entrar(page);
    // Con 7 equipos se juegan las tres rondas, y en la primera sobra uno: lucha contra el león.
    const equipos = ["Lobos", "Hienas", "Osos", "Linces", "Zorros", "Tigres", "Halcones"];
    for (const nombre of equipos) {
      await crearEquipo(page, nombre);
    }
    await expect(fase(page)).toHaveText("Preparación");

    await page.getByRole("button", { name: "Empezar el entrenamiento" }).click();
    await expect(fase(page)).toHaveText("Entrenamiento");

    // Nadie ha enviado modelo ni ha forjado: al cerrar el mercado se les asigna por defecto.
    await page.getByRole("button", { name: "Cerrar el mercado" }).click();
    await expect(fase(page)).toHaveText("Mercado cerrado");
    await expect(avisoDe(page)).toContainText("Sin modelo propio (juegan con el modelo de reserva)");
    await expect(filasDe(page, "Gladiadores")).toHaveCount(equipos.length);

    // A partir de aquí, el botón principal dice siempre lo que toca: se pulsa hasta el final.
    const boton = page.locator("button.boton-principal");
    const fin = page.getByText("El taller ha terminado: no queda ningún paso.");
    const pulsados: string[] = [];
    while (!(await fin.isVisible())) {
      const texto = await boton.innerText();
      pulsados.push(texto);
      expect(pulsados.length, `Demasiados pasos: ${pulsados.join(" → ")}`).toBeLessThan(60);
      await boton.click();
      // El paso ha terminado cuando el botón pasa a decir otra cosa (o ya no queda ninguno).
      await expect(boton.or(fin)).not.toHaveText(texto, { timeout: 15_000 });
    }

    expect(pulsados[0]).toBe("Empezar la Ronda 1");
    expect(pulsados).toContain("Lanzar la subronda 1");
    expect(pulsados).toContain("Lanzar la subronda 5");
    expect(pulsados.filter((paso) => paso === "Abrir los puntos extra")).toHaveLength(2);
    expect(pulsados).toContain("Empezar la Ronda 2");
    expect(pulsados).toContain("Empezar la Final");
    expect(pulsados.at(-1)).toBe("Dar los premios");
    await expect(fase(page)).toHaveText("Premios");
    await expect(page.getByRole("list", { name: "Clasificación final" }).getByRole("listitem")).toHaveCount(equipos.length);
    await expect(page.getByRole("list", { name: "Clasificación final" }).getByRole("listitem").first()).toContainText("🥇");

    // Y se deja todo como al principio.
    await page.getByRole("button", { name: "Reiniciar y borrar los equipos" }).click();
    await expect(avisoDe(page)).toContainText("Taller reiniciado");
    await expect(fase(page)).toHaveText("Preparación");
    await expect(page.getByText("Todavía no hay equipos.")).toBeVisible();
  });
});
