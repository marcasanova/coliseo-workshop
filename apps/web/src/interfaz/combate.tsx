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
  /** Notas cortas, para leerlas de lejos con muchos combates a la vez (la arena). */
  compacto?: boolean;
  /** Se llama una vez, cuando el combate llega a su último turno. */
  alTerminar?: () => void;
}

/** Cómo ha acabado cada uno, cuando el combate ha terminado. */
type Final = "gana" | "pierde" | "empate" | null;

interface PropsDeMarcador {
  nombre: string;
  lado: LadoDeEscena;
  final: Final;
  compacto: boolean;
}

/** Nombre, vida y lo que hace, fuera de la escena para no tapar a los luchadores. */
function Marcador({ nombre, lado, final, compacto }: PropsDeMarcador) {
  const clases = ["marcador-lado", lado.furia && "marcador-furia"];
  const quiereOtra = lado.accion && lado.preferida && lado.preferida !== lado.accion;

  return (
    <div role="group" aria-label={nombre} className={clases.filter(Boolean).join(" ")}>
      <h3>{nombre}</h3>
      <div className="marcador-vida">
        <progress className="barra-de-vida" max={lado.vidaMaxima} value={lado.vida} aria-label={`Vida de ${nombre}`} />
        <span className="marcador-cifra">{lado.vida}</span>
      </div>
      <div className="marcador-notas">
        {final === "gana" && <p className="nota-gana">🏆 Gana</p>}
        {final === "empate" && <p className="nota-accion">🤝 Empate</p>}
        {final === "pierde" && <p className="nota-ko">{lado.ko ? "💀 KO" : "Pierde"}</p>}
        {!final && lado.accion && lado.probabilidad !== null && (
          <p className="nota-accion">
            {compacto
              ? `${NOMBRE_ACCION[lado.accion]} ${Math.round(lado.probabilidad * 100)}\u202f%`
              : `Acción: ${NOMBRE_ACCION[lado.accion]} (${porcentaje(lado.probabilidad)})`}
          </p>
        )}
        {!final && !compacto && quiereOtra && (
          <p>Su modelo prefería {NOMBRE_ACCION[lado.preferida!]}, pero la fatiga no le deja repetirla.</p>
        )}
        {!final && lado.fatiga < 1 && (
          <p>
            {compacto ? `😮‍💨 ${Math.round(lado.fatiga * 100)}\u202f%` : `😮‍💨 Fatiga: golpea al ${porcentaje(lado.fatiga)}.`}
          </p>
        )}
        {!final && lado.furia && (
          <p className="nota-furia">{compacto ? "🔥 Furia" : "🔥 Furia: le queda poca vida y pega más fuerte."}</p>
        )}
      </div>
    </div>
  );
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

/** El dibujo de un luchador en la escena. Lo que le pasa lo cuenta su marcador. */
function Luchador({ nombre, lado, aspecto, turno, mirando, gana }: PropsDeLuchador) {
  const clases = ["luchador", lado.ko && "luchador-ko", gana && "luchador-gana"];
  // Quien pega se lanza hacia delante; la clase cambia cada turno para que el salto se repita.
  const pega = !lado.ko && (lado.accion === "atacar" || lado.accion === "fuerte");
  const golpe = pega ? `${turno % 2 === 0 ? "golpe-par" : "golpe-impar"}${lado.accion === "fuerte" ? " golpe-fuerte" : ""}` : "";
  const grito = aspecto.tipo === "gladiador" ? aspecto.grito : undefined;

  return (
    <div className={clases.filter(Boolean).join(" ")} data-luchador={nombre}>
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
  compacto = false,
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

  const final = (quien: "a" | "b"): Final => {
    if (!terminado) return null;
    if (reproduccion.resultado === "empate") return "empate";
    return reproduccion.resultado === quien ? "gana" : "pierde";
  };

  return (
    <section className={`combate${compacto ? " combate-compacto" : ""}`} aria-label={`${a} contra ${b}`}>
      <div className="combate-marcador">
        <Marcador nombre={a} lado={escena.a} final={final("a")} compacto={compacto} />
        <span className="combate-vs" aria-hidden="true">
          VS
        </span>
        <Marcador nombre={b} lado={escena.b} final={final("b")} compacto={compacto} />
      </div>
      <div className="combate-escena" aria-hidden="true">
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
        {/* Si se acaban los turnos, un cartel bien grande: gana quien tiene más vida, no por KO. */}
        {terminado && registro.motivo === "limite" && <span className="combate-tiempo">¡TIEMPO!</span>}
      </div>
      <p className="combate-texto" data-testid="combate-texto" aria-live="polite">
        {escena.texto}
      </p>
      {terminado && (
        <p className="combate-desenlace">
          <strong>{reproduccion.desenlace}</strong>
        </p>
      )}
      {controles && (
        <div className="combate-controles">
          {terminado ? (
            <button
              type="button"
              onClick={() => {
                setIndice(0);
                setEnMarcha(true);
              }}
            >
              Repetir
            </button>
          ) : (
            <>
              <button type="button" onClick={() => setEnMarcha(!enMarcha)}>
                {enMarcha ? "Pausa" : "Seguir"}
              </button>
              <button type="button" onClick={() => setIndice(ultimo)}>
                Ir al final
              </button>
            </>
          )}
        </div>
      )}
    </section>
  );
}
