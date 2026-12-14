"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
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

/** Un enlace de la cabecera: se marca si es la página en la que se está. */
function Pagina({ href, children }: { href: string; children: string }) {
  const aqui = usePathname() === href;
  return (
    <Link href={href} aria-current={aqui ? "page" : undefined}>
      {children}
    </Link>
  );
}

/** Cabecera de las páginas de un equipo: quién es, por dónde moverse y cómo salir. */
export function CabeceraDeEquipo({ nombre }: { nombre: string }) {
  return (
    <header className="cabecera no-imprimir">
      <strong>Coliseo · {nombre}</strong>
      <nav aria-label="Páginas del equipo">
        <Pagina href="/equipo">Panel</Pagina>
        <Pagina href="/equipo/modelos">Modelos</Pagina>
        <Pagina href="/equipo/forja">Forja</Pagina>
        <Pagina href="/equipo/sparring">Sparring</Pagina>
        <Pagina href="/equipo/torneo">Torneo</Pagina>
      </nav>
      <Salir entrada="/" />
    </header>
  );
}

/** Cabecera del panel de admin. */
export function CabeceraDeAdmin() {
  return (
    <header className="cabecera admin no-imprimir">
      <strong>Coliseo · Admin</strong>
      <nav aria-label="Páginas de admin">
        <Pagina href="/admin">Panel</Pagina>
        <Pagina href="/admin/codigos">Hoja de códigos</Pagina>
        <Link href="/arena" target="_blank" rel="noopener noreferrer">
          Pantalla del proyector
        </Link>
      </nav>
      <Salir entrada="/admin/entrar" />
    </header>
  );
}
