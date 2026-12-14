"use client";

import { BOTS, type Bot } from "@coliseo/motor";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { pedir } from "./api";
import { Combate } from "./combate";
import { aspectoDe, aspectoDeBot, Personaje, ROJO, type Aspecto } from "./personaje";
import { NOMBRE_BOT } from "./textos";
import type { DatosDeBiblioteca, DatosDeEquipo, DatosDeSparring, Medallas } from "./tipos";
import { Aviso, type TextoDeAviso } from "./use-accion";
import { useDatos } from "./use-datos";

/** El combate que se está viendo. */
interface EnLaArena {
  datos: DatosDeSparring & { mensaje: string };
  /** Las medallas que había antes: las nuevas no se enseñan hasta que acaba la animación. */
  medallasAntes: Medallas;
  terminado: boolean;
}

/** El gladiador del equipo en el sparring (el servidor manda su arma, su armadura y sus colores). */
function aspectoDeLuchador(gladiador: DatosDeSparring["gladiador"]): Aspecto {
  const { arma, armadura } = gladiador;
  return arma && armadura ? aspectoDe({ ...gladiador, arma, armadura }) : ROJO;
}

function ListaDeMedallas({ medallas }: { medallas: Medallas }) {
  return (
    <ul aria-label="Medallas" className="medallas">
      {BOTS.map((bot) => (
        <li key={bot} className={medallas[bot] ? "ganada" : undefined}>
          <span className="medalla-marca">{medallas[bot] ? "🏅" : "⬜"}</span> {NOMBRE_BOT[bot]}
        </li>
      ))}
    </ul>
  );
}

/** Sparring: combates de prueba contra los bots, con el modelo que el equipo elija. */
export function Sparring() {
  const equipo = useDatos<DatosDeEquipo>("/api/equipo", { cadaMs: 5000, entrada: "/" });
  const biblioteca = useDatos<DatosDeBiblioteca>("/api/equipo/modelos", { cadaMs: 5000 });
  const [elegido, setElegido] = useState<string | null>(null);
  const [luchando, setLuchando] = useState(false);
  const [combate, setCombate] = useState<EnLaArena | null>(null);
  const [aviso, setAviso] = useState<TextoDeAviso | null>(null);

  const datos = equipo.datos;
  const modelos = biblioteca.datos?.modelos ?? [];
  // Lucha el que se elija aquí; si no se ha tocado el selector, el activo.
  const modeloId = modelos.some((modelo) => modelo.id === elegido) ? elegido : (datos?.modeloActivoId ?? null);

  async function luchar(bot: Bot) {
    if (!datos) {
      return;
    }
    setLuchando(true);
    setAviso(null);
    const respuesta = await pedir<DatosDeSparring>("/api/equipo/sparring", {
      metodo: "POST",
      cuerpo: { bot, modeloId },
    });
    setLuchando(false);
    if (!respuesta.ok) {
      setAviso({ ok: false, texto: respuesta.mensaje });
      return;
    }
    setCombate({ datos: respuesta.datos, medallasAntes: datos.medallas, terminado: false });
  }

  function alTerminar() {
    setCombate((actual) => (actual ? { ...actual, terminado: true } : actual));
    void equipo.recargar();
  }

  // Al acabar el combate, el resultado puede quedar debajo de la pantalla: se baja hasta él.
  const resultado = useRef<HTMLParagraphElement>(null);
  const terminado = combate?.terminado === true;
  useEffect(() => {
    if (terminado) {
      resultado.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [terminado]);

  const error = equipo.error ?? biblioteca.error;
  const viendo = combate !== null && !combate.terminado;
  const medallas = combate ? (combate.terminado ? combate.datos.medallas : combate.medallasAntes) : datos?.medallas;

  return (
    <main>
      <h1>Sparring</h1>
      {(equipo.cargando || biblioteca.cargando) && <p>Cargando…</p>}
      {error && (
        <p role="alert" className="aviso aviso-error">
          {error}
        </p>
      )}

      {datos && biblioteca.datos && (
        <>
          {datos.permisos.sparring ? (
            datos.modeloActivoId === null ? (
              <p>Antes de luchar, envía un modelo desde el notebook.</p>
            ) : datos.forja === null ? (
              <p>
                Antes de luchar, forja tu gladiador. <Link href="/equipo/forja">Ir a la forja</Link>
              </p>
            ) : (
              <section>
                <p>
                  Lucha <strong>{datos.forja.nombre}</strong>. Elige un rival: cada victoria te da su medalla.
                </p>
                <p>
                  <label htmlFor="modelo">Modelo que lucha</label>{" "}
                  <select id="modelo" value={modeloId ?? ""} onChange={(evento) => setElegido(evento.target.value)}>
                    {modelos.map((modelo) => (
                      <option key={modelo.id} value={modelo.id}>
                        #{modelo.numero} {modelo.nombre}
                        {modelo.activo ? " (activo)" : ""}
                      </option>
                    ))}
                  </select>
                </p>
                <div className="rivales">
                  {BOTS.map((bot) => (
                    <button
                      key={bot}
                      type="button"
                      disabled={luchando || viendo}
                      onClick={() => luchar(bot)}
                      aria-label={`Luchar contra: ${NOMBRE_BOT[bot]}`}
                    >
                      <Personaje aspecto={aspectoDeBot(bot)} mirando="izquierda" />
                      {NOMBRE_BOT[bot]}
                    </button>
                  ))}
                </div>
              </section>
            )
          ) : datos.fase === "preparacion" ? (
            <p>El sparring se abre cuando los profes empiecen el entrenamiento.</p>
          ) : (
            <p>El mercado está cerrado: ya no hay sparring.</p>
          )}

          <Aviso aviso={aviso} />

          {combate && (
            <section>
              <h2>Combate</h2>
              <p>
                Lucha el modelo #{combate.datos.modelo.numero} «{combate.datos.modelo.nombre}».
              </p>
              <Combate
                key={combate.datos.id}
                registro={combate.datos.registro}
                nombres={{ a: combate.datos.gladiador.nombre, b: combate.datos.rival.nombre }}
                aspecto={{ a: aspectoDeLuchador(combate.datos.gladiador), b: aspectoDeBot(combate.datos.bot) }}
                alTerminar={alTerminar}
              />
              {combate.terminado && (
                <p ref={resultado} role="status" className="aviso aviso-ok">
                  {combate.datos.mensaje}
                </p>
              )}
            </section>
          )}

          <h2>Medallas</h2>
          {medallas && <ListaDeMedallas medallas={medallas} />}
        </>
      )}
    </main>
  );
}
