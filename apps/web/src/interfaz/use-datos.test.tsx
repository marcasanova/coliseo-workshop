// @vitest-environment happy-dom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { irA } from "./navegar";
import { useDatos } from "./use-datos";

vi.mock("./navegar", () => ({ irA: vi.fn() }));

type Respuesta = [estado: number, cuerpo: unknown] | "sin conexión";

/** Un servidor que va respondiendo, en orden, lo que se le dice (y repite lo último). */
function servidor(...respuestas: Respuesta[]) {
  let llamada = 0;
  const fetchFalso = vi.fn(async () => {
    const respuesta = respuestas[Math.min(llamada++, respuestas.length - 1)];
    if (respuesta === undefined || respuesta === "sin conexión") {
      throw new TypeError("Failed to fetch");
    }
    return Response.json(respuesta[1], { status: respuesta[0] });
  });
  vi.stubGlobal("fetch", fetchFalso);
  return fetchFalso;
}

beforeEach(() => {
  vi.mocked(irA).mockClear();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("useDatos", () => {
  it("pide la ruta al montarse: primero carga y después tiene los datos", async () => {
    const fetchFalso = servidor([200, { fase: "entrenamiento", mensaje: "✅ Equipo Lobos." }]);

    const { result } = renderHook(() => useDatos<{ fase: string }>("/api/equipo"));
    expect(result.current).toMatchObject({ datos: null, error: null, cargando: true });

    await waitFor(() => expect(result.current.cargando).toBe(false));
    expect(result.current.datos).toEqual({ fase: "entrenamiento", mensaje: "✅ Equipo Lobos." });
    expect(result.current.error).toBeNull();
    expect(fetchFalso).toHaveBeenCalledTimes(1);
  });

  it("si la API responde un error, lo deja en `error`", async () => {
    servidor([500, { mensaje: "❌ Algo ha fallado en el servidor. Avisa a los profes." }]);

    const { result } = renderHook(() => useDatos("/api/equipo"));

    await waitFor(() => expect(result.current.cargando).toBe(false));
    expect(result.current.datos).toBeNull();
    expect(result.current.error).toBe("❌ Algo ha fallado en el servidor. Avisa a los profes.");
  });

  it("recargar vuelve a pedir y cambia los datos", async () => {
    const fetchFalso = servidor(
      [200, { fase: "entrenamiento", mensaje: "uno" }],
      [200, { fase: "mercado_cerrado", mensaje: "dos" }],
    );
    const { result } = renderHook(() => useDatos<{ fase: string }>("/api/equipo"));
    await waitFor(() => expect(result.current.datos?.fase).toBe("entrenamiento"));

    await act(() => result.current.recargar());

    expect(result.current.datos?.fase).toBe("mercado_cerrado");
    expect(fetchFalso).toHaveBeenCalledTimes(2);
  });

  it("con `cadaMs` vuelve a pedir cada cierto tiempo, y deja de hacerlo al desmontarse", async () => {
    vi.useFakeTimers();
    const fetchFalso = servidor(
      [200, { fase: "entrenamiento", mensaje: "uno" }],
      [200, { fase: "mercado_cerrado", mensaje: "dos" }],
    );
    const { result, unmount } = renderHook(() => useDatos<{ fase: string }>("/api/equipo", { cadaMs: 5000 }));
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(result.current.datos?.fase).toBe("entrenamiento");

    await act(() => vi.advanceTimersByTimeAsync(4999));
    expect(fetchFalso).toHaveBeenCalledTimes(1);
    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(fetchFalso).toHaveBeenCalledTimes(2);
    expect(result.current.datos?.fase).toBe("mercado_cerrado");

    unmount();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(fetchFalso).toHaveBeenCalledTimes(2);
  });

  it("si una actualización falla, conserva lo que ya había y enseña el error; al volver, lo quita", async () => {
    vi.useFakeTimers();
    servidor([200, { fase: "entrenamiento", mensaje: "uno" }], "sin conexión", [
      200,
      { fase: "mercado_cerrado", mensaje: "tres" },
    ]);
    const { result } = renderHook(() => useDatos<{ fase: string }>("/api/equipo", { cadaMs: 5000 }));
    await act(() => vi.advanceTimersByTimeAsync(0));

    await act(() => vi.advanceTimersByTimeAsync(5000));
    expect(result.current.datos?.fase).toBe("entrenamiento");
    expect(result.current.error).toMatch(/^❌ No se ha podido conectar/);

    await act(() => vi.advanceTimersByTimeAsync(5000));
    expect(result.current.datos?.fase).toBe("mercado_cerrado");
    expect(result.current.error).toBeNull();
  });

  it("401: si se ha perdido la sesión, lleva a la página de entrada", async () => {
    servidor([401, { mensaje: "🔒 Entra con el código de tu equipo." }]);

    const { result } = renderHook(() => useDatos("/api/equipo", { entrada: "/" }));

    await waitFor(() => expect(result.current.cargando).toBe(false));
    expect(irA).toHaveBeenCalledWith("/");
  });

  it("401 sin página de entrada: solo enseña el error", async () => {
    servidor([401, { mensaje: "🔒 Entra con el código de tu equipo." }]);

    const { result } = renderHook(() => useDatos("/api/equipo"));

    await waitFor(() => expect(result.current.cargando).toBe(false));
    expect(result.current.error).toBe("🔒 Entra con el código de tu equipo.");
    expect(irA).not.toHaveBeenCalled();
  });

  it("una respuesta que llega tarde no pisa a la de una petición más nueva", async () => {
    const pendientes = new Map<string, (respuesta: Response) => void>();
    vi.stubGlobal(
      "fetch",
      vi.fn((ruta: string) => new Promise<Response>((resolver) => pendientes.set(ruta, resolver))),
    );
    const { result, rerender } = renderHook(({ ruta }) => useDatos<{ de: string }>(ruta), {
      initialProps: { ruta: "/api/lenta" },
    });
    rerender({ ruta: "/api/rapida" });

    await act(async () => pendientes.get("/api/rapida")?.(Response.json({ de: "rapida", mensaje: "ok" })));
    await act(async () => pendientes.get("/api/lenta")?.(Response.json({ de: "lenta", mensaje: "ok" })));

    expect(result.current.datos?.de).toBe("rapida");
    expect(result.current.cargando).toBe(false);
  });

  it("si cambia la ruta, pide la nueva", async () => {
    const fetchFalso = servidor([200, { mensaje: "ok" }]);
    const { rerender } = renderHook(({ ruta }) => useDatos(ruta), { initialProps: { ruta: "/api/uno" } });
    await waitFor(() => expect(fetchFalso).toHaveBeenCalledTimes(1));

    rerender({ ruta: "/api/dos" });

    await waitFor(() => expect(fetchFalso).toHaveBeenCalledTimes(2));
    expect(fetchFalso.mock.calls.map((llamada) => (llamada as unknown[])[0])).toEqual(["/api/uno", "/api/dos"]);
  });
});
