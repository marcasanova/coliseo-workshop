"use client";

import { BOTS } from "@coliseo/motor";
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { NOMBRE_FASE } from "@/servidor/fases";
import { leerCodigo } from "./codigo-guardado";
import { pasosDelPanel, type Paso } from "./pasos";
import { aspectoDe, Personaje } from "./personaje";
import { NOMBRE_BOT } from "./textos";
import type { DatosDeEquipo } from "./tipos";
import { useDatos } from "./use-datos";

/** Cada cuánto se mira si los profes han cambiado de fase. */
const CADA_MS = 5000;

const sinCambios = () => () => {};

/** Paso 1: el botón que abre el notebook y el código de equipo para pegarlo allí. */
function Notebook({ url }: { url: string | null }) {
  // El código está en la pestaña del navegador: en el servidor no existe.
  const codigo = useSyncExternalStore(sinCambios, leerCodigo, () => null);
  const [copiado, setCopiado] = useState<string | null>(null);

  async function copiar(texto: string) {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado("✅ Código copiado.");
    } catch {
      setCopiado("❌ No se ha podido copiar: selecciónalo y cópialo a mano.");
    }
  }

  return (
    <div>
      {url ? (
        <p>
          <a href={url} target="_blank" rel="noopener noreferrer" className="boton">
            Abrir el notebook en Colab
          </a>
        </p>
      ) : (
        <p>El enlace al notebook todavía no está puesto: pídeselo a los profes.</p>
      )}
      {codigo ? (
        <p>
          Tu código de equipo: <code>{codigo}</code>{" "}
          <button type="button" onClick={() => copiar(codigo)}>
            Copiar el código
          </button>{" "}
          {copiado && <span role="status">{copiado}</span>}
        </p>
      ) : (
        <p>En el notebook, usa el mismo código con el que has entrado aquí.</p>
      )}
    </div>
  );
}

function PasoDelPanel({ paso, notebookUrl }: { paso: Paso; notebookUrl: string | null }) {
  const marca = paso.hecho ? "✅" : paso.abierto ? "▶️" : "🔒";
  const clase = ["paso", !paso.abierto && "paso-cerrado", paso.hecho && "paso-hecho"].filter(Boolean).join(" ");
  return (
    <li className={clase}>
      <h2>
        <span aria-hidden="true">{marca} </span>
        {paso.abierto && paso.enlace ? <Link href={paso.enlace}>{paso.titulo}</Link> : paso.titulo}
      </h2>
      <p>{paso.texto}</p>
      {paso.numero === 1 && paso.abierto && <Notebook url={notebookUrl} />}
    </li>
  );
}

/** Panel del equipo: los 5 pasos, que se abren según la fase y lo que el equipo lleva hecho. */
export function Panel({ notebookUrl }: { notebookUrl: string | null }) {
  const { datos, error, cargando } = useDatos<DatosDeEquipo>("/api/equipo", { cadaMs: CADA_MS, entrada: "/" });

  if (cargando) {
    return (
      <main>
        <p>Cargando…</p>
      </main>
    );
  }
  if (!datos) {
    return (
      <main>
        <p role="alert" className="aviso aviso-error">
          {error}
        </p>
      </main>
    );
  }

  const ganadas = BOTS.filter((bot) => datos.medallas[bot]);
  const pasos = pasosDelPanel({
    fase: datos.fase,
    permisos: datos.permisos,
    tieneModelo: datos.modeloActivoId !== null,
    tieneForja: datos.forja !== null,
    medallas: ganadas.length,
  });

  return (
    <main>
      <h1>Equipo {datos.equipo.nombre}</h1>
      {error && (
        <p role="alert" className="aviso aviso-error">
          {error}
        </p>
      )}
      <div className="carnet">
        {datos.forja && <Personaje aspecto={aspectoDe(datos.forja)} />}
        <div className="carnet-datos">
          <p>
            Fase del taller: <strong>{NOMBRE_FASE[datos.fase]}</strong>
          </p>
          {datos.forja && <p>Tu gladiador: {datos.forja.nombre}</p>}
          {ganadas.length > 0 && (
            <p>
              Medallas:{" "}
              {ganadas.map((bot) => (
                <span key={bot} className="medalla">
                  🏅 {NOMBRE_BOT[bot]}
                </span>
              ))}
            </p>
          )}
        </div>
      </div>
      <ol className="pasos">
        {pasos.map((paso) => (
          <PasoDelPanel key={paso.numero} paso={paso} notebookUrl={notebookUrl} />
        ))}
      </ol>
    </main>
  );
}
