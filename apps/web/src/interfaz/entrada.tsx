"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { pedir } from "./api";
import { guardarCodigo } from "./codigo-guardado";
import { irA } from "./navegar";
import { AZUL, Personaje, ROJO } from "./personaje";

/** Página de entrada de los equipos: el código que les han dado los profes. */
export function Entrada() {
  const [codigo, setCodigo] = useState("");
  const [entrando, setEntrando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function entrar(evento: FormEvent) {
    evento.preventDefault();
    if (entrando) return;
    setEntrando(true);
    setError(null);
    const respuesta = await pedir("/api/sesion", { metodo: "POST", cuerpo: { codigo } });
    if (!respuesta.ok) {
      setError(respuesta.mensaje);
      setEntrando(false);
      return;
    }
    guardarCodigo(codigo);
    // El botón sigue desactivado hasta que cambia la página.
    irA("/equipo");
  }

  return (
    <main className="entrada">
      <h1>Coliseo</h1>
      <div className="entrada-duelo" aria-hidden="true">
        <Personaje aspecto={ROJO} pose="atacar" />
        <Personaje aspecto={AZUL} pose="defender" mirando="izquierda" />
      </div>
      <p>Escribe el código que os han dado los profes para entrar con vuestro equipo.</p>
      <form onSubmit={entrar}>
        <label htmlFor="codigo">Código de equipo</label>
        <input
          id="codigo"
          name="codigo"
          value={codigo}
          onChange={(evento) => setCodigo(evento.target.value)}
          placeholder="LOBO-1234"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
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
        <Link href="/admin">Soy profe</Link>
      </p>
    </main>
  );
}
