"use client";

import {
  NOMBRES_ARMADURAS,
  NOMBRES_ARMAS,
  PUNTOS_LIBRES,
  statsDe,
  type Arma,
  type Armadura,
  type Puntos,
  type Stats,
} from "@coliseo/motor";
import { useState, type FormEvent } from "react";
import { aspectoDe, Personaje } from "./personaje";
import { RepartoDePuntos, repartidos } from "./reparto-de-puntos";
import { NOMBRE_ARMA, NOMBRE_ARMADURA, NOMBRE_STAT, STATS } from "./textos";
import type { DatosDeEquipo, ForjaDeEquipo } from "./tipos";
import { Aviso, useAccion } from "./use-accion";
import { useDatos } from "./use-datos";

/** Lo que hay en el formulario antes de forjar por primera vez. */
const FORJA_NUEVA = {
  nombre: "",
  color1: "#b3261e",
  color2: "#f2c14e",
  grito: "",
  arma: "espada" as Arma,
  armadura: "media" as Armadura,
  puntos: { fuerza: 0, velocidad: 0, defensa: 0 } as Puntos,
};

/** «Fuerza 10 · Velocidad 11 · Defensa 8» */
export function LineaDeStats({ stats }: { stats: Stats }) {
  return (
    <p aria-label="Stats de tu gladiador" className="stats">
      {STATS.map((stat) => `${NOMBRE_STAT[stat]} ${stats[stat]}`).join(" · ")}
    </p>
  );
}

/** El gladiador en la arena, con su nombre en el cartel y su grito en un bocadillo. */
function Vitrina({ forja }: { forja: Pick<ForjaDeEquipo, "nombre" | "grito" | "color1" | "color2" | "arma" | "armadura"> }) {
  return (
    <div className="vitrina" aria-hidden="true">
      {forja.nombre.trim() && <p className="vitrina-nombre">{forja.nombre}</p>}
      {forja.grito.trim() ? <p className="bocadillo">{forja.grito}</p> : <p className="bocadillo bocadillo-vacio">…</p>}
      <Personaje aspecto={aspectoDe(forja)} />
    </div>
  );
}

function Formulario({ inicial }: { inicial: ForjaDeEquipo | null }) {
  const [forja, setForja] = useState(() => {
    if (!inicial) {
      return FORJA_NUEVA;
    }
    const { nombre, color1, color2, grito, arma, armadura, puntos } = inicial;
    return { nombre, color1, color2, grito, arma, armadura, puntos };
  });
  const { enCurso, aviso, ejecutar } = useAccion();
  const cambiar = (cambios: Partial<typeof forja>) => setForja((actual) => ({ ...actual, ...cambios }));
  const completa = repartidos(forja.puntos) === PUNTOS_LIBRES;

  function guardar(evento: FormEvent) {
    evento.preventDefault();
    void ejecutar("/api/equipo/forja", { metodo: "PUT", cuerpo: forja });
  }

  return (
    <form onSubmit={guardar} className="forja">
      <div>
        <fieldset>
          <legend>Apariencia</legend>
          <div className="campos">
            <label htmlFor="nombre">Nombre del gladiador</label>
            <input
              id="nombre"
              value={forja.nombre}
              onChange={(evento) => cambiar({ nombre: evento.target.value })}
              maxLength={30}
              autoComplete="off"
            />
            <label htmlFor="grito">Grito de guerra (opcional)</label>
            <input
              id="grito"
              value={forja.grito}
              onChange={(evento) => cambiar({ grito: evento.target.value })}
              maxLength={80}
              autoComplete="off"
            />
            <label htmlFor="color1">Color principal</label>
            <input
              id="color1"
              type="color"
              value={forja.color1}
              onChange={(evento) => cambiar({ color1: evento.target.value })}
            />
            <label htmlFor="color2">Color secundario</label>
            <input
              id="color2"
              type="color"
              value={forja.color2}
              onChange={(evento) => cambiar({ color2: evento.target.value })}
            />
          </div>
        </fieldset>

        <fieldset>
          <legend>Equipo</legend>
          <div className="campos">
            <label htmlFor="arma">Arma</label>
            <select id="arma" value={forja.arma} onChange={(evento) => cambiar({ arma: evento.target.value as Arma })}>
              {NOMBRES_ARMAS.map((arma) => (
                <option key={arma} value={arma}>
                  {NOMBRE_ARMA[arma]}
                </option>
              ))}
            </select>
            <label htmlFor="armadura">Armadura</label>
            <select
              id="armadura"
              value={forja.armadura}
              onChange={(evento) => cambiar({ armadura: evento.target.value as Armadura })}
            >
              {NOMBRES_ARMADURAS.map((armadura) => (
                <option key={armadura} value={armadura}>
                  {NOMBRE_ARMADURA[armadura]}
                </option>
              ))}
            </select>
          </div>
        </fieldset>

        <fieldset>
          <legend>Puntos libres</legend>
          <RepartoDePuntos
            puntos={forja.puntos}
            total={PUNTOS_LIBRES}
            alCambiar={(puntos) => cambiar({ puntos })}
          />
          {/* Lo que hace cada stat (docs/logica-del-juego.md §2.2), sin decir qué forja es la mejor. */}
          <ul className="forja-ayuda" aria-label="Qué hace cada stat">
            <li>
              <strong>Fuerza</strong>: más daño con el Ataque fuerte.
            </li>
            <li>
              <strong>Velocidad</strong>: más daño con Atacar. Si los dos hacen lo mismo, el más rápido golpea
              primero y pega más.
            </li>
            <li>
              <strong>Defensa</strong>: más daño al Defender y menos daño de todos los golpes que recibes.
            </li>
          </ul>
          <p className="forja-pista">
            <span aria-hidden="true">💡 </span>
            La mejor combinación depende de cómo juega vuestro modelo: probad varias en el sparring.
          </p>
        </fieldset>
      </div>

      <div className="forja-vista">
        <h2>Así queda tu gladiador</h2>
        <Vitrina forja={forja} />
        <LineaDeStats stats={statsDe(forja.arma, forja.armadura, forja.puntos)} />
        <button type="submit" className="boton-principal" disabled={enCurso || !completa}>
          Guardar la forja
        </button>
        <Aviso aviso={aviso} />
      </div>
    </form>
  );
}

/** La forja guardada, solo para mirarla. */
function Ficha({ forja }: { forja: ForjaDeEquipo }) {
  return (
    <section className="forja">
      <div>
        <h2>{forja.nombre}</h2>
        <p>
          {NOMBRE_ARMA[forja.arma]} y armadura {NOMBRE_ARMADURA[forja.armadura].toLowerCase()}.
        </p>
        {forja.grito && <p>«{forja.grito}»</p>}
        <p>
          Colores: <span className="muestra" style={{ background: forja.color1 }} />{" "}
          <span className="muestra" style={{ background: forja.color2 }} />
        </p>
        <LineaDeStats stats={forja.stats} />
      </div>
      <div className="forja-vista">
        <Vitrina forja={forja} />
      </div>
    </section>
  );
}

/** Forja: el equipo le da nombre, colores, arma, armadura y puntos a su gladiador. */
export function Forja() {
  const { datos, error, cargando } = useDatos<DatosDeEquipo>("/api/equipo", { cadaMs: 5000, entrada: "/" });

  return (
    <main>
      <h1>Forja</h1>
      {cargando && <p>Cargando…</p>}
      {error && (
        <p role="alert" className="aviso aviso-error">
          {error}
        </p>
      )}
      {datos &&
        (datos.permisos.forja ? (
          <Formulario inicial={datos.forja} />
        ) : datos.fase === "preparacion" ? (
          <p>La forja se abre cuando los profes empiecen el entrenamiento.</p>
        ) : datos.forja ? (
          <>
            <p>La forja está cerrada: tu gladiador ya no se puede cambiar.</p>
            <Ficha forja={datos.forja} />
          </>
        ) : (
          <p>
            No has forjado a tiempo: tu gladiador lucha con el equipo por defecto. Lo puedes ver en la página
            del torneo.
          </p>
        ))}
    </main>
  );
}
