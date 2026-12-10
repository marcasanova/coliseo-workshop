// @vitest-environment happy-dom
import { cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAvisosDelTorneo } from "./use-avisos-del-torneo";

/** Un Supabase de mentira que apunta a qué se suscribe el hook. */
const supabase = vi.hoisted(() => {
  const canal = {
    on: vi.fn(),
    subscribe: vi.fn(),
  };
  canal.on.mockReturnValue(canal);
  canal.subscribe.mockReturnValue(canal);
  const cliente = { channel: vi.fn(() => canal), removeChannel: vi.fn() };
  return { canal, cliente, createClient: vi.fn(() => cliente) };
});

vi.mock("@supabase/supabase-js", () => ({ createClient: supabase.createClient }));

beforeEach(() => {
  vi.clearAllMocks();
  supabase.canal.on.mockReturnValue(supabase.canal);
  supabase.canal.subscribe.mockReturnValue(supabase.canal);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_publishable_prueba");
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

describe("useAvisosDelTorneo", () => {
  it("se conecta con la clave pública y escucha los cambios de `torneo_estado`", () => {
    renderHook(() => useAvisosDelTorneo(vi.fn()));

    expect(supabase.createClient).toHaveBeenCalledWith(
      "http://127.0.0.1:54321",
      "sb_publishable_prueba",
      expect.objectContaining({ auth: { persistSession: false, autoRefreshToken: false } }),
    );
    expect(supabase.canal.on).toHaveBeenCalledWith(
      "postgres_changes",
      { event: "*", schema: "public", table: "torneo_estado" },
      expect.any(Function),
    );
    expect(supabase.canal.subscribe).toHaveBeenCalledTimes(1);
  });

  it("avisa cada vez que cambia el estado del torneo", () => {
    const alCambiar = vi.fn();
    renderHook(() => useAvisosDelTorneo(alCambiar));
    const alLlegar = supabase.canal.on.mock.calls[0]?.[2] as () => void;

    alLlegar();
    alLlegar();
    expect(alCambiar).toHaveBeenCalledTimes(2);
  });

  it("al reconectarse también avisa: puede haberse perdido algún cambio", () => {
    const alCambiar = vi.fn();
    renderHook(() => useAvisosDelTorneo(alCambiar));
    const alConectar = supabase.canal.subscribe.mock.calls[0]?.[0] as (estado: string) => void;

    alConectar("SUBSCRIBED");
    expect(alCambiar).toHaveBeenCalledTimes(1);
    alConectar("CHANNEL_ERROR");
    alConectar("TIMED_OUT");
    expect(alCambiar).toHaveBeenCalledTimes(1);
  });

  it("al desmontarse deja de escuchar", () => {
    const { unmount } = renderHook(() => useAvisosDelTorneo(vi.fn()));
    expect(supabase.cliente.removeChannel).not.toHaveBeenCalled();
    unmount();
    expect(supabase.cliente.removeChannel).toHaveBeenCalledWith(supabase.canal);
  });

  it("usa siempre el último aviso que le pasan, sin volver a suscribirse", () => {
    const primero = vi.fn();
    const segundo = vi.fn();
    const { rerender } = renderHook(({ aviso }) => useAvisosDelTorneo(aviso), { initialProps: { aviso: primero } });
    rerender({ aviso: segundo });

    (supabase.canal.on.mock.calls[0]?.[2] as () => void)();
    expect(primero).not.toHaveBeenCalled();
    expect(segundo).toHaveBeenCalledTimes(1);
    expect(supabase.cliente.channel).toHaveBeenCalledTimes(1);
  });

  it("sin la dirección o la clave pública no se conecta (queda el sondeo de respaldo)", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "");
    renderHook(() => useAvisosDelTorneo(vi.fn()));
    expect(supabase.createClient).not.toHaveBeenCalled();
  });
});
