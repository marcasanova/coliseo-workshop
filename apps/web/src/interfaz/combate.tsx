"use client";

import type { RegistroCombate } from "@coliseo/motor";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { NOMBRE_ACCION, porcentaje, reproducir, type LadoDeEscena } from "./reproductor";

/** Lo que dura cada turno en pantalla. */
export const MS_POR_TURNO = 1200;

interface Props {
  registro: RegistroCombate;
  nombres: { a: string; b: string };
  msPorTurno?: number;
  /** Con botones de pausa, ir al final y repetir. En la arena no hay. */
  controles?: boolean;
  /** Se llama una vez, cuando el combate llega a su último turno. */
  alTerminar?: () => void;
}

function Luchador({ nombre, lado }: { nombre: string; lado: LadoDeEscena }) {
  return (
    <div role="group" aria-label={nombre} className={lado.ko ? "luchador luchador-ko" : "luchador"}>
      <h3>{nombre}</h3>
      <progress className="barra-de-vida" max={lado.vidaMaxima} value={lado.vida} aria-label={`Vida de ${nombre}`} />
      <p>
        Vida: {lado.vida} de {lado.vidaMaxima}
      </p>
      {lado.danioRecibido > 0 && (
        <p>
          <strong>−{lado.danioRecibido}</strong>
        </p>
      )}
      {lado.accion && lado.probabilidad !== null && (
        <p>
          Acción: {NOMBRE_ACCION[lado.accion]} ({porcentaje(lado.probabilidad)})
        </p>
      )}
      {lado.accion && lado.preferida && lado.preferida !== lado.accion && (
        <p>Su modelo prefería {NOMBRE_ACCION[lado.preferida]}, pero la fatiga no le deja repetirla.</p>
      )}
      {lado.fatiga < 1 && <p>😮‍💨 Fatiga: golpea al {porcentaje(lado.fatiga)}.</p>}
      {lado.furia && <p>🔥 Furia: le queda poca vida y pega más fuerte.</p>}
      {lado.ko && <p>💀 KO</p>}
    </div>
  );
}

/**
 * Un combate turno a turno: avanza solo, una escena cada `msPorTurno`. Para volver a
 * empezar con otro combate, cámbiale la `key`.
 */
export function Combate({ registro, nombres, msPorTurno = MS_POR_TURNO, controles = true, alTerminar }: Props) {
  const { a, b } = nombres;
  const reproduccion = useMemo(() => reproducir(registro, { a, b }), [registro, a, b]);
  const [indice, setIndice] = useState(0);
  const [enMarcha, setEnMarcha] = useState(true);

  const ultimo = reproduccion.escenas.length - 1;
  const terminado = indice >= ultimo;
  const escena = reproduccion.escenas[Math.min(indice, ultimo)];

  useEffect(() => {
    if (!enMarcha || terminado) {
      return;
    }
    const reloj = setInterval(() => setIndice((actual) => Math.min(actual + 1, ultimo)), msPorTurno);
    return () => clearInterval(reloj);
  }, [enMarcha, terminado, ultimo, msPorTurno]);

  // Repetir el combate no vuelve a avisar: ya se terminó una vez.
  const avisado = useRef(false);
  const avisar = useEffectEvent(() => alTerminar?.());
  useEffect(() => {
    if (terminado && !avisado.current) {
      avisado.current = true;
      avisar();
    }
  }, [terminado]);

  if (!escena) {
    return null;
  }

  return (
    <section className="combate" aria-label={`${a} contra ${b}`}>
      <div className="combate-lados">
        <Luchador nombre={a} lado={escena.a} />
        <Luchador nombre={b} lado={escena.b} />
      </div>
      <p className="combate-texto" data-testid="combate-texto" aria-live="polite">
        {escena.texto}
      </p>
      {terminado && (
        <p>
          <strong>{reproduccion.desenlace}</strong>
        </p>
      )}
      <div className="combate-controles">
        <span>
          Turno {escena.turno} de {ultimo}
        </span>
        {controles && !terminado && (
          <>
            <button type="button" onClick={() => setEnMarcha(!enMarcha)}>
              {enMarcha ? "Pausa" : "Seguir"}
            </button>
            <button type="button" onClick={() => setIndice(ultimo)}>
              Ir al final
            </button>
          </>
        )}
        {controles && terminado && (
          <button
            type="button"
            onClick={() => {
              setIndice(0);
              setEnMarcha(true);
            }}
          >
            Repetir
          </button>
        )}
      </div>
    </section>
  );
}
