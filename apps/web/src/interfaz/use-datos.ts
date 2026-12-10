"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { pedir } from "./api";
import { irA } from "./navegar";

interface Estado<Datos> {
  /** La ruta de la que son estos datos; `null` hasta la primera respuesta. */
  ruta: string | null;
  datos: (Datos & { mensaje: string }) | null;
  error: string | null;
}

export interface Carga<Datos> {
  datos: (Datos & { mensaje: string }) | null;
  /** El mensaje del último fallo, si lo último que se pidió falló. */
  error: string | null;
  /** Todavía no ha llegado la primera respuesta de esta ruta. */
  cargando: boolean;
  recargar: () => Promise<void>;
}

export interface OpcionesDeCarga {
  /** Vuelve a pedir los datos cada tantos milisegundos, para ver los cambios de los demás. */
  cadaMs?: number;
  /** Página a la que ir si la API responde que no hay sesión (401). */
  entrada?: string;
}

/**
 * Pide una ruta `GET` de la API al montarse y guarda lo que responde. Si una actualización
 * falla se conserva lo que ya se veía, para que un corte de la Wi-Fi no vacíe la pantalla.
 */
export function useDatos<Datos = Record<string, unknown>>(
  ruta: string,
  opciones: OpcionesDeCarga = {},
): Carga<Datos> {
  const { cadaMs, entrada } = opciones;
  const [estado, setEstado] = useState<Estado<Datos>>({ ruta: null, datos: null, error: null });
  /** La última petición lanzada: una respuesta que llega tarde no pisa a otra más nueva. */
  const ultima = useRef<object | null>(null);

  const cargar = useCallback(() => {
    const peticion = {};
    ultima.current = peticion;
    return pedir<Datos>(ruta).then((respuesta) => {
      if (ultima.current !== peticion) {
        return;
      }
      if (respuesta.ok) {
        setEstado({ ruta, datos: respuesta.datos, error: null });
        return;
      }
      if (respuesta.estado === 401 && entrada) {
        irA(entrada);
      }
      setEstado((anterior) => ({
        ruta,
        datos: anterior.ruta === ruta ? anterior.datos : null,
        error: respuesta.mensaje,
      }));
    });
  }, [ruta, entrada]);

  useEffect(() => {
    void cargar();
    const reloj = cadaMs ? setInterval(() => void cargar(), cadaMs) : null;
    return () => {
      if (reloj) clearInterval(reloj);
      // Lo que estuviera en camino ya no interesa.
      ultima.current = null;
    };
  }, [cargar, cadaMs]);

  const deEstaRuta = estado.ruta === ruta;
  return {
    datos: deEstaRuta ? estado.datos : null,
    error: deEstaRuta ? estado.error : null,
    cargando: !deEstaRuta,
    recargar: cargar,
  };
}
