"use client";

import { useCallback, useState } from "react";
import { pedir, type OpcionesDePeticion, type Respuesta } from "./api";

export interface TextoDeAviso {
  ok: boolean;
  texto: string;
}

/**
 * Para los botones que cambian algo: lanza la petición, dice si está en curso (para
 * desactivar el botón) y guarda el mensaje de la API para enseñarlo.
 */
export function useAccion() {
  const [enCurso, setEnCurso] = useState(false);
  const [aviso, setAviso] = useState<TextoDeAviso | null>(null);

  const ejecutar = useCallback(
    async <Datos = Record<string, unknown>,>(
      ruta: string,
      opciones: OpcionesDePeticion,
    ): Promise<Respuesta<Datos>> => {
      setEnCurso(true);
      setAviso(null);
      const respuesta = await pedir<Datos>(ruta, opciones);
      setEnCurso(false);
      setAviso(
        respuesta.ok
          ? { ok: true, texto: respuesta.datos.mensaje }
          : { ok: false, texto: respuesta.mensaje },
      );
      return respuesta;
    },
    [],
  );

  return { enCurso, aviso, ejecutar, ponerAviso: setAviso };
}

/** El mensaje de la última acción: los errores avisan a los lectores de pantalla. */
export function Aviso({ aviso }: { aviso: TextoDeAviso | null }) {
  if (!aviso) {
    return null;
  }
  return (
    <p role={aviso.ok ? "status" : "alert"} className={aviso.ok ? "aviso aviso-ok" : "aviso aviso-error"}>
      {aviso.texto}
    </p>
  );
}
