"use client";

import Link from "next/link";
import { useState } from "react";
import { pedir } from "./api";
import { olvidarCodigo } from "./codigo-guardado";
import { irA } from "./navegar";

/** Cierra la sesión y vuelve a la página de entrada. */
function Salir({ entrada }: { entrada: string }) {
  const [saliendo, setSaliendo] = useState(false);

  async function salir() {
    setSaliendo(true);
    await pedir("/api/sesion", { metodo: "DELETE" });
    olvidarCodigo();
    irA(entrada);
  }

  return (
    <button type="button" onClick={salir} disabled={saliendo}>
      Salir
    </button>
  );
}

/** Cabecera de las páginas de un equipo: quién es, por dónde moverse y cómo salir. */
export function CabeceraDeEquipo({ nombre }: { nombre: string }) {
  return (
    <header className="cabecera no-imprimir">
      <strong>Coliseo · {nombre}</strong>
      <nav aria-label="Páginas del equipo">
        <Link href="/equipo">Panel</Link>
        <Link href="/equipo/modelos">Modelos</Link>
        <Link href="/equipo/forja">Forja</Link>
        <Link href="/equipo/sparring">Sparring</Link>
        <Link href="/equipo/torneo">Torneo</Link>
      </nav>
      <Salir entrada="/" />
    </header>
  );
}

/** Cabecera del panel de admin. */
export function CabeceraDeAdmin() {
  return (
    <header className="cabecera no-imprimir">
      <strong>Coliseo · Admin</strong>
      <nav aria-label="Páginas de admin">
        <Link href="/admin">Panel</Link>
        <Link href="/admin/codigos">Hoja de códigos</Link>
        <Link href="/arena" target="_blank" rel="noopener noreferrer">
          Abrir la arena
        </Link>
      </nav>
      <Salir entrada="/admin/entrar" />
    </header>
  );
}
