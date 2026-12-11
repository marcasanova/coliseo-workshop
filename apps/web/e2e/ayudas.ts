import { COLUMNAS, type ModeloJson } from "@coliseo/motor";
import { expect, type APIRequestContext, type APIResponse, type Page } from "@playwright/test";
import { CONTRASENA_ADMIN } from "./constantes";

/**
 * El taller visto desde fuera: lo que harían los profes desde su panel y los alumnos desde
 * el notebook, pero llamando a la API directamente para preparar cada test.
 */

async function bien(respuesta: APIResponse, que: string): Promise<Record<string, unknown>> {
  expect(respuesta.ok(), `${que}: ${respuesta.status()} ${await respuesta.text()}`).toBe(true);
  return respuesta.json();
}

/** Abre la sesión de admin en ese contexto (el del test o el de una página). */
export async function entrarComoAdmin(api: APIRequestContext): Promise<void> {
  await bien(await api.post("/api/admin/sesion", { data: { contrasena: CONTRASENA_ADMIN } }), "Entrar como admin");
}

/** Deja el taller como recién estrenado: sin equipos y en la preparación. */
export async function tallerVacio(api: APIRequestContext): Promise<void> {
  await entrarComoAdmin(api);
  await bien(await api.post("/api/admin/reiniciar", { data: { conservarEquipos: false } }), "Reiniciar el taller");
}

export async function crearEquipo(api: APIRequestContext, nombre: string): Promise<{ id: string; nombre: string; codigo: string }> {
  const { equipo } = await bien(await api.post("/api/admin/equipos", { data: { nombre } }), `Crear el equipo ${nombre}`);
  return equipo as { id: string; nombre: string; codigo: string };
}

export async function ponerFase(api: APIRequestContext, fase: string): Promise<void> {
  await bien(await api.put("/api/admin/fase", { data: { fase } }), `Pasar a la fase ${fase}`);
}

export async function lanzarSubronda(api: APIRequestContext, subronda: number): Promise<void> {
  await bien(await api.post("/api/admin/torneo/subronda", { data: { subronda } }), `Lanzar la subronda ${subronda}`);
}

/** Envía un modelo como lo hace el notebook: con el código del equipo en la cabecera. */
export async function enviarModelo(api: APIRequestContext, codigo: string, nombre: string): Promise<void> {
  const modelo: ModeloJson = {
    formato: "coliseo-modelo/1",
    nombre,
    algoritmo: "arbol",
    columnas: [...COLUMNAS],
    clases: ["atacar", "fuerte", "defender"],
    // Un árbol de una sola hoja: ataca casi siempre.
    arboles: [{ feature: [-1], umbral: [0], izq: [-1], der: [-1], valor: [[0.6, 0.3, 0.1]] }],
    boosting: null,
    metricas: { acierto_test: 0.41, filas_entrenamiento: 45000 },
    parametros: { max_depth: 1 },
  };
  await bien(
    await api.post("/api/v1/modelos", { data: modelo, headers: { "X-Codigo-Equipo": codigo } }),
    `Enviar el modelo ${nombre}`,
  );
}

/** Entra en la web con el código de un equipo, como un alumno. */
export async function entrarConCodigo(pagina: Page, codigo: string): Promise<void> {
  await pagina.goto("/");
  await pagina.getByLabel("Código de equipo").fill(codigo);
  await pagina.getByRole("button", { name: "Entrar" }).click();
  await pagina.waitForURL("**/equipo");
}

/** Acepta las preguntas de «¿seguro?» del panel de admin. */
export function aceptarPreguntas(pagina: Page): void {
  pagina.on("dialog", (dialogo) => void dialogo.accept());
}

/** El mensaje de error de la página (Next tiene su propio `role="alert"` fuera de `main`). */
export function errorDe(pagina: Page) {
  return pagina.locator("main [role=alert]");
}

/** El mensaje de que algo ha ido bien. */
export function avisoDe(pagina: Page) {
  return pagina.locator("main [role=status]");
}
