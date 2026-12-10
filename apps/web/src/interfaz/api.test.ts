import { afterEach, describe, expect, it, vi } from "vitest";
import { pedir } from "./api";

function servidorQueResponde(estado: number, cuerpo: unknown) {
  const fetchFalso = vi.fn(async () =>
    typeof cuerpo === "string"
      ? new Response(cuerpo, { status: estado })
      : Response.json(cuerpo, { status: estado }),
  );
  vi.stubGlobal("fetch", fetchFalso);
  return fetchFalso;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("pedir", () => {
  it("GET: devuelve los datos de la respuesta", async () => {
    const fetchFalso = servidorQueResponde(200, { fase: "entrenamiento", mensaje: "✅ Equipo Lobos." });

    const respuesta = await pedir<{ fase: string }>("/api/equipo");

    expect(respuesta).toEqual({
      ok: true,
      estado: 200,
      datos: { fase: "entrenamiento", mensaje: "✅ Equipo Lobos." },
    });
    expect(fetchFalso).toHaveBeenCalledWith("/api/equipo", {
      method: "GET",
      headers: {},
      body: undefined,
      cache: "no-store",
    });
  });

  it("con cuerpo: lo manda como JSON con el método indicado", async () => {
    const fetchFalso = servidorQueResponde(201, { mensaje: "✅ Hecho." });

    await pedir("/api/admin/equipos", { metodo: "POST", cuerpo: { nombre: "Lobos" } });

    expect(fetchFalso).toHaveBeenCalledWith("/api/admin/equipos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: '{"nombre":"Lobos"}',
      cache: "no-store",
    });
  });

  it("un error de la API llega con su código y su mensaje", async () => {
    servidorQueResponde(409, { mensaje: "❌ Antes de luchar, forja tu gladiador." });

    expect(await pedir("/api/equipo/sparring", { metodo: "POST", cuerpo: { bot: "facil" } })).toEqual({
      ok: false,
      estado: 409,
      mensaje: "❌ Antes de luchar, forja tu gladiador.",
    });
  });

  it("si la respuesta no es un JSON con mensaje, da un mensaje que se puede enseñar", async () => {
    servidorQueResponde(502, "<html>Bad Gateway</html>");
    expect(await pedir("/api/equipo")).toEqual({
      ok: false,
      estado: 502,
      mensaje: "❌ El servidor ha respondido algo inesperado (502). Avisa a los profes.",
    });

    servidorQueResponde(200, ["no", "es", "un", "objeto"]);
    expect(await pedir("/api/equipo")).toMatchObject({ ok: false, estado: 200 });

    servidorQueResponde(500, { error: "sin mensaje" });
    expect(await pedir("/api/equipo")).toEqual({
      ok: false,
      estado: 500,
      mensaje: "❌ El servidor ha respondido algo inesperado (500). Avisa a los profes.",
    });
  });

  it("sin conexión: estado 0 y un mensaje claro, sin lanzar", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );

    expect(await pedir("/api/equipo")).toEqual({
      ok: false,
      estado: 0,
      mensaje: "❌ No se ha podido conectar con el servidor. Comprueba la conexión y vuelve a probar.",
    });
  });
});
