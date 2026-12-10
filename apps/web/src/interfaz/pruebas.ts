/**
 * Ayudas para los tests de componentes: un servidor de mentira que responde por ruta.
 */
import { vi } from "vitest";
import { permite, type Fase } from "@/servidor/fases";
import type { DatosDeEquipo } from "./tipos";

type Contestacion = [estado: number, cuerpo: unknown];

export interface Llamada {
  metodo: string;
  ruta: string;
  cuerpo: unknown;
}

/**
 * Sustituye `fetch` por un servidor que responde según «MÉTODO ruta». Cada ruta puede dar
 * una respuesta fija o una función que la calcula con el cuerpo recibido. Devuelve las
 * llamadas que se van haciendo, y `responder` para cambiar una respuesta a mitad del test.
 */
export function servidorFalso(
  rutas: Record<string, Contestacion | ((cuerpo: unknown) => Contestacion)>,
) {
  const llamadas: Llamada[] = [];
  const fetchFalso = vi.fn(async (ruta: string, opciones: RequestInit = {}) => {
    const metodo = opciones.method ?? "GET";
    const cuerpo = typeof opciones.body === "string" ? JSON.parse(opciones.body) : undefined;
    llamadas.push({ metodo, ruta, cuerpo });
    const contestacion = rutas[`${metodo} ${ruta}`];
    if (!contestacion) {
      return Response.json({ mensaje: `❌ Ruta sin preparar en el test: ${metodo} ${ruta}` }, { status: 500 });
    }
    const [estado, respuesta] = typeof contestacion === "function" ? contestacion(cuerpo) : contestacion;
    return Response.json(respuesta, { status: estado });
  });
  vi.stubGlobal("fetch", fetchFalso);

  return {
    llamadas,
    /** Las llamadas que cambian algo (todas menos los GET). */
    cambios: () => llamadas.filter((llamada) => llamada.metodo !== "GET"),
    responder(clave: string, contestacion: Contestacion) {
      rutas[clave] = contestacion;
    },
  };
}

/** Lo que responde `GET /api/equipo` para un equipo de prueba en esa fase. */
export function datosDeEquipo(
  fase: Fase,
  cambios: Partial<DatosDeEquipo> = {},
): DatosDeEquipo & { mensaje: string } {
  return {
    equipo: { id: "e1", nombre: "Lobos" },
    fase,
    permisos: {
      enviar_modelo: permite(fase, "enviar_modelo"),
      forja: permite(fase, "forja"),
      sparring: permite(fase, "sparring"),
      bonus: permite(fase, "bonus"),
    },
    forja: null,
    modeloActivoId: null,
    medallas: { facil: false, medio: false, dificil: false, leon: false },
    mensaje: "✅ Equipo Lobos.",
    ...cambios,
  };
}
