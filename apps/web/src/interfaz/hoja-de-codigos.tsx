"use client";

import { useState, useSyncExternalStore } from "react";
import { codigosApuntados } from "./codigos-de-admin";
import { imprimir } from "./navegar";
import type { EquipoDeAdmin } from "./tipos";
import { useDatos } from "./use-datos";

const sinCambios = () => () => {};

/** Hoja para imprimir y recortar: una tarjeta por equipo con su código. */
export function HojaDeCodigos() {
  const { datos, error, cargando } = useDatos<{ equipos: EquipoDeAdmin[] }>("/api/admin/equipos", {
    entrada: "/admin/entrar",
  });
  const [codigos] = useState(codigosApuntados);
  // La dirección solo se sabe en el navegador.
  const direccion = useSyncExternalStore(
    sinCambios,
    () => window.location.origin,
    () => "",
  );

  const equipos = datos?.equipos ?? [];
  const conCodigo = equipos.filter((equipo) => codigos[equipo.id]);
  const sinCodigo = equipos.filter((equipo) => !codigos[equipo.id]);

  return (
    <main className="admin">
      <h1 className="no-imprimir">Hoja de códigos</h1>
      {cargando && <p>Cargando…</p>}
      {error && (
        <p role="alert" className="aviso aviso-error">
          {error}
        </p>
      )}
      {datos && equipos.length === 0 && <p>Todavía no hay equipos: créalos en el panel.</p>}
      {sinCodigo.length > 0 && (
        <p className="aviso no-imprimir">
          Este navegador no tiene apuntado el código de: {sinCodigo.map((equipo) => equipo.nombre).join(", ")}. Dales un
          código nuevo desde el panel para que salgan en la hoja.
        </p>
      )}
      {conCodigo.length > 0 && (
        <>
          <p className="no-imprimir">
            <button type="button" className="boton-principal" onClick={imprimir}>
              Imprimir
            </button>
          </p>
          <ul aria-label="Códigos de los equipos" className="hoja-de-codigos">
            {conCodigo.map((equipo) => (
              <li key={equipo.id}>
                <strong>Equipo {equipo.nombre}</strong>
                <p>Entra en {direccion} con este código:</p>
                <code>{codigos[equipo.id]}</code>
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}
