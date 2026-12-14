"use client";

import { useSyncExternalStore } from "react";
import { imprimir } from "./navegar";
import type { EquipoDeAdmin } from "./tipos";
import { useDatos } from "./use-datos";

const sinCambios = () => () => {};

/** Hoja para imprimir y recortar: una tarjeta por equipo con su código. */
export function HojaDeCodigos() {
  const { datos, error, cargando } = useDatos<{ equipos: EquipoDeAdmin[] }>("/api/admin/equipos", {
    entrada: "/admin/entrar",
  });
  // La dirección solo se sabe en el navegador.
  const direccion = useSyncExternalStore(
    sinCambios,
    () => window.location.origin,
    () => "",
  );

  const equipos = datos?.equipos ?? [];
  const conCodigo = equipos.filter((equipo) => equipo.codigo);
  const sinCodigo = equipos.filter((equipo) => !equipo.codigo);

  return (
    <main className="admin">
      <h1 className="no-imprimir">Hoja de códigos</h1>
      <p className="no-imprimir">
        Para imprimir o guardar en PDF: una tarjeta por equipo para recortar y repartir el día del taller, con la
        dirección de la web y su código.
      </p>
      {cargando && <p>Cargando…</p>}
      {error && (
        <p role="alert" className="aviso aviso-error">
          {error}
        </p>
      )}
      {datos && equipos.length === 0 && <p>Todavía no hay equipos: créalos en el panel.</p>}
      {sinCodigo.length > 0 && (
        <p className="aviso no-imprimir">
          Estos equipos no tienen código guardado: {sinCodigo.map((equipo) => equipo.nombre).join(", ")}. Dales un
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
                <code>{equipo.codigo}</code>
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}
