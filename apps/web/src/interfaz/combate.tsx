"use client";

import type { RegistroCombate } from "@coliseo/motor";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { AZUL, Personaje, ROJO, type Aspecto } from "./personaje";
import { NOMBRE_ACCION, porcentaje, reproducir, type LadoDeEscena } from "./reproductor";

/** Lo que dura cada turno en pantalla. */
export const MS_POR_TURNO = 1200;

/** Lo que suena cuando alguien recibe un golpe. */
const ONOMATOPEYAS = ["¡PAF!", "¡ZAS!", "¡PUM!", "¡CRAC!", "¡BONK!", "¡TOMA!"];

interface Props {
  registro: RegistroCombate;
  nombres: { a: string; b: string };
  /** Cómo se dibuja cada uno. Si no se dice, dos gladiadores cualesquiera. */
  aspecto?: { a: Aspecto; b: Aspecto };
  msPorTurno?: number;
  /** Con botones de pausa, ir al final y repetir. En la arena no hay. */
  controles?: boolean;
  /** Se llama una vez, cuando el combate llega a su último turno. */
  alTerminar?: () => void;
}

interface PropsDeLuchador {
  nombre: string;
  lado: LadoDeEscena;
  aspecto: Aspecto;
  turno: number;
  /** El de la izquierda mira a la derecha, y al revés. */
  mirando: "derecha" | "izquierda";
  gana: boolean;
}

function Luchador({ nombre, lado, aspecto, turno, mirando, gana }: PropsDeLuchador) {
  const clases = ["luchador", lado.ko && "luchador-ko", lado.furia && "luchador-furia", gana && "luchador-gana"];
  // Quien pega se lanza hacia delante; la clase cambia cada turno para que el salto se repita.
  const pega = !lado.ko && (lado.accion === "atacar" || lado.accion === "fuerte");
  const golpe = pega ? `${turno % 2 === 0 ? "golpe-par" : "golpe-impar"}${lado.accion === "fuerte" ? " golpe-fuerte" : ""}` : "";
  const grito = aspecto.tipo === "gladiador" ? aspecto.grito : undefined;

  return (
    <div role="group" aria-label={nombre} className={clases.filter(Boolean).join(" ")}>
      <div className="luchador-cartel">
        <h3>{nombre}</h3>
        <progress className="barra-de-vida" max={lado.vidaMaxima} value={lado.vida} aria-label={`Vida de ${nombre}`} />
        <p>
          Vida: {lado.vida} de {lado.vidaMaxima}
        </p>
      </div>
      <div className="luchador-notas">
        {lado.accion && lado.probabilidad !== null && (
          <p className="nota-accion">
            Acción: {NOMBRE_ACCION[lado.accion]} ({porcentaje(lado.probabilidad)})
          </p>
        )}
        {lado.accion && lado.preferida && lado.preferida !== lado.accion && (
          <p>Su modelo prefería {NOMBRE_ACCION[lado.preferida]}, pero la fatiga no le deja repetirla.</p>
        )}
        {lado.fatiga < 1 && <p>😮‍💨 Fatiga: golpea al {porcentaje(lado.fatiga)}.</p>}
        {lado.furia && <p className="nota-furia">🔥 Furia: le queda poca vida y pega más fuerte.</p>}
        {lado.ko && <p className="nota-ko">💀 KO</p>}
      </div>
      <div className={`luchador-figura ${golpe}`}>
        {turno === 0 && grito && (
          <span className="bocadillo" aria-hidden="true">
            {grito}
          </span>
        )}
        <Personaje
          aspecto={aspecto}
          pose={lado.accion ?? "reposo"}
          ko={lado.ko}
          golpeado={lado.danioRecibido > 0}
          furia={lado.furia}
          cansado={lado.fatiga < 1}
          mirando={mirando}
        />
        {lado.danioRecibido > 0 && (
          <>
            <span key={`impacto-${turno}`} className="impacto">
              <strong>−{lado.danioRecibido}</strong>
            </span>
            <span key={`onomatopeya-${turno}`} className="onomatopeya" aria-hidden="true">
              {ONOMATOPEYAS[(turno + (mirando === "derecha" ? 0 : 3)) % ONOMATOPEYAS.length]}
            </span>
          </>
        )}
      </div>
    </div>
  );
}

/**
 * Un combate turno a turno: avanza solo, una escena cada `msPorTurno`. Para volver a
 * empezar con otro combate, cámbiale la `key`.
 */
export function Combate({
  registro,
  nombres,
  aspecto = { a: ROJO, b: AZUL },
  msPorTurno = MS_POR_TURNO,
  controles = true,
  alTerminar,
}: Props) {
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
      <div className="combate-escena">
        <div className="combate-lados">
          <Luchador
            nombre={a}
            lado={escena.a}
            aspecto={aspecto.a}
            turno={escena.turno}
            mirando="derecha"
            gana={terminado && reproduccion.resultado === "a"}
          />
          <Luchador
            nombre={b}
            lado={escena.b}
            aspecto={aspecto.b}
            turno={escena.turno}
            mirando="izquierda"
            gana={terminado && reproduccion.resultado === "b"}
          />
        </div>
        <span className="combate-vs" aria-hidden="true">
          VS
        </span>
        {/* Si se acaban los turnos, un cartel bien grande: gana quien tiene más vida, no por KO. */}
        {terminado && registro.motivo === "limite" && (
          <span className="combate-tiempo" aria-hidden="true">
            ¡TIEMPO!
          </span>
        )}
      </div>
      <p className="combate-texto" data-testid="combate-texto" aria-live="polite">
        {escena.texto}
      </p>
      {terminado && (
        <p className="combate-desenlace">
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
