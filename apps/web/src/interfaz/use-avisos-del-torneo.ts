"use client";

import { createClient } from "@supabase/supabase-js";
import { useEffect, useEffectEvent } from "react";

/**
 * Avisa cuando cambia el estado del torneo (una fase nueva, una subronda lanzada), para que
 * la arena lo enseñe al momento. Escucha por Realtime la tabla `torneo_estado`, que es lo
 * único que la clave pública de Supabase puede leer: el aviso no lleva datos, solo dice
 * «ha cambiado algo», y los datos se piden después a la API con la sesión de admin.
 */
export function useAvisosDelTorneo(alCambiar: () => void): void {
  const avisar = useEffectEvent(alCambiar);

  useEffect(() => {
    // Las variables NEXT_PUBLIC_ se escriben enteras para que Next las meta en el navegador.
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const clave = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!url || !clave) {
      return;
    }
    const supabase = createClient(url, clave, { auth: { persistSession: false, autoRefreshToken: false } });
    const canal = supabase
      .channel("torneo_estado")
      .on("postgres_changes", { event: "*", schema: "public", table: "torneo_estado" }, () => avisar())
      .subscribe((estado) => {
        // Al conectar (y al reconectar tras un corte) puede haberse perdido algún cambio.
        if (estado === "SUBSCRIBED") {
          avisar();
        }
      });
    return () => {
      void supabase.removeChannel(canal);
    };
  }, []);
}
