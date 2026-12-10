"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { pedir } from "./api";
import { irA } from "./navegar";

/** Página de entrada de los profes: la contraseña de admin. */
export function EntradaDeAdmin() {
  const [contrasena, setContrasena] = useState("");
  const [entrando, setEntrando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function entrar(evento: FormEvent) {
    evento.preventDefault();
    if (entrando) return;
    setEntrando(true);
    setError(null);
    const respuesta = await pedir("/api/admin/sesion", { metodo: "POST", cuerpo: { contrasena } });
    if (!respuesta.ok) {
      setError(respuesta.mensaje);
      setEntrando(false);
      return;
    }
    // El botón sigue desactivado hasta que cambia la página.
    irA("/admin");
  }

  return (
    <main>
      <h1>Coliseo · Admin</h1>
      <form onSubmit={entrar}>
        <label htmlFor="contrasena">Contraseña de admin</label>
        <input
          id="contrasena"
          name="contrasena"
          type="password"
          value={contrasena}
          onChange={(evento) => setContrasena(evento.target.value)}
          autoComplete="current-password"
          autoFocus
          required
        />
        <button type="submit" disabled={entrando}>
          {entrando ? "Entrando…" : "Entrar"}
        </button>
      </form>
      {error && (
        <p role="alert" className="aviso aviso-error">
          {error}
        </p>
      )}
      <p>
        <Link href="/">Soy de un equipo</Link>
      </p>
    </main>
  );
}
