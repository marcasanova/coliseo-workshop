import { expect, test } from "@playwright/test";
import { avisoDe, crearEquipo, enviarModelo, entrarConCodigo, errorDe, ponerFase, tallerVacio } from "./ayudas";
import { NOTEBOOK_URL } from "./constantes";

/** El recorrido de un equipo durante el entrenamiento: entrar, modelo, forja y sparring. */
test.describe("Equipo", () => {
  let codigo: string;

  test.beforeEach(async ({ request }) => {
    await tallerVacio(request);
    codigo = (await crearEquipo(request, "Lobos")).codigo;
  });

  test("sin haber entrado, las páginas de equipo mandan a la entrada", async ({ page }) => {
    await page.goto("/equipo/forja");
    await expect(page).toHaveURL("/");
    await expect(page.getByLabel("Código de equipo")).toBeVisible();
  });

  test("con un código que no existe no se entra", async ({ page }) => {
    await page.goto("/");
    await page.getByLabel("Código de equipo").fill("NADIE-0000");
    await page.getByRole("button", { name: "Entrar" }).click();

    await expect(errorDe(page)).toContainText("Ese código de equipo no existe");
    await expect(page).toHaveURL("/");
  });

  test("antes del entrenamiento el panel tiene los pasos cerrados, y se abren solos cuando empieza", async ({ page, request }) => {
    await entrarConCodigo(page, codigo);

    await expect(page.getByRole("heading", { level: 1, name: "Equipo Lobos" })).toBeVisible();
    await expect(page.getByText("Espera a que los profes empiecen el entrenamiento.").first()).toBeVisible();
    await expect(page.getByRole("link", { name: "Abrir el notebook en Colab" })).toHaveCount(0);

    // Los profes abren el entrenamiento: el panel se entera sin recargar la página.
    await ponerFase(request, "entrenamiento");
    const notebook = page.getByRole("link", { name: "Abrir el notebook en Colab" });
    await expect(notebook).toBeVisible({ timeout: 10_000 });
    await expect(notebook).toHaveAttribute("href", NOTEBOOK_URL);
    await expect(page.getByText(codigo)).toBeVisible();
  });

  test("entrena: recibe su modelo, le cambia el nombre, forja su gladiador y lucha contra un bot", async ({ page, request }) => {
    await ponerFase(request, "entrenamiento");
    await entrarConCodigo(page, codigo);

    // Modelos: el que llega del notebook aparece sin recargar.
    await page.getByRole("navigation").getByRole("link", { name: "Modelos" }).click();
    await expect(page.getByText("Entrena un modelo en el notebook y envíalo con tu código de equipo: aparecerá aquí.")).toBeVisible();
    await enviarModelo(request, codigo, "arbolito");
    const nombre = page.getByLabel("Nombre del modelo #1", { exact: true });
    await expect(nombre).toHaveValue("arbolito", { timeout: 10_000 });
    await expect(page.getByText("✅ Activo")).toBeVisible();

    await nombre.fill("el bueno");
    await page.getByRole("button", { name: "Guardar el nombre del modelo #1" }).click();
    await expect(avisoDe(page)).toHaveText("✅ El modelo #1 ahora se llama «el bueno».");

    // Llega un segundo modelo y lo elige para luchar.
    await enviarModelo(request, codigo, "el nuevo");
    await page.getByRole("button", { name: "Usar el modelo #2" }).click({ timeout: 10_000 });
    await expect(avisoDe(page)).toContainText("Tu gladiador luchará con el modelo #2 «el nuevo»");
    await expect(page.getByRole("button", { name: "Usar el modelo #1" })).toBeVisible();

    // Forja: la vista previa cambia mientras se elige.
    await page.getByRole("navigation").getByRole("link", { name: "Forja" }).click();
    await page.getByLabel("Nombre del gladiador").fill("Lobo");
    await page.getByLabel("Arma", { exact: true }).selectOption("hacha");
    await page.getByLabel("Armadura").selectOption("pesada");
    for (let i = 0; i < 5; i++) {
      await page.getByRole("button", { name: "Más Fuerza" }).click();
    }
    await expect(page.getByLabel("Stats de tu gladiador")).toHaveText("Fuerza 17 · Velocidad 5 · Defensa 14");
    await page.getByRole("button", { name: "Guardar la forja" }).click();
    await expect(avisoDe(page)).toHaveText("✅ Forja guardada: «Lobo» está listo para luchar.");

    // Al volver, la forja sigue ahí.
    await page.reload();
    await expect(page.getByLabel("Nombre del gladiador")).toHaveValue("Lobo");
    await expect(page.getByLabel("Arma", { exact: true })).toHaveValue("hacha");

    // Sparring: el combate se ve turno a turno y el resultado solo sale al final.
    await page.getByRole("navigation").getByRole("link", { name: "Sparring" }).click();
    await page.getByRole("button", { name: "Luchar contra: Bot fácil" }).click();
    const combate = page.getByRole("region", { name: /^Lobo contra / });
    await expect(combate).toBeVisible();
    await expect(page.getByText("Lucha el modelo #2 «el nuevo».")).toBeVisible();
    await expect(combate.getByTestId("combate-texto")).toHaveText(/^Turno [1-9]\d*:/, { timeout: 5_000 });
    await expect(avisoDe(page)).toHaveCount(0);

    await combate.getByRole("button", { name: "Ir al final" }).click();
    await expect(avisoDe(page)).toContainText(/Victoria|Derrota|Empate/);
    await expect(avisoDe(page)).toContainText(/tu modelo acertó \d+ de \d+ jugadas/);
    await expect(page.getByRole("list", { name: "Medallas" }).getByRole("listitem")).toHaveCount(4);

    // El panel lo resume todo.
    await page.getByRole("navigation").getByRole("link", { name: "Panel" }).click();
    await expect(page.getByText("Tu gladiador: Lobo")).toBeVisible();
  });

  test("salir cierra la sesión", async ({ page }) => {
    await entrarConCodigo(page, codigo);
    await page.getByRole("button", { name: "Salir" }).click();

    await expect(page.getByLabel("Código de equipo")).toBeVisible();
    await page.goto("/equipo");
    await expect(page).toHaveURL("/");
  });
});
