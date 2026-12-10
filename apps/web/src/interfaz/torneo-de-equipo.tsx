"use client";

import type { Puntos, Stats } from "@coliseo/motor";
import { useState, type FormEvent } from "react";
import { RepartoDePuntos, repartidos } from "./reparto-de-puntos";
import { NOMBRE_STAT, STATS } from "./textos";
import type { DatosDelTorneoDeEquipo, GladiadorDelTorneo, RondaDelTorneo } from "./tipos";
import { fraseDelPlan, nombreDeRonda } from "./torneo-textos";
import { Clasificacion, FichaDeGladiador, Podio, ResultadosDeCombates } from "./torneo-vistas";
import { Aviso, useAccion } from "./use-accion";
import { useDatos } from "./use-datos";

const SIN_PUNTOS: Puntos = { fuerza: 0, velocidad: 0, defensa: 0 };

interface PropsDeReparto {
  /** Stats del gladiador sin los puntos extra de esta fase. */
  base: Stats;
  guardados: Puntos | null;
  total: number;
  alGuardar: () => void;
}

/** Reparto de los puntos extra de un clasificado, con la vista previa de sus stats. */
function RepartoDePuntosExtra({ base, guardados, total, alGuardar }: PropsDeReparto) {
  const [puntos, setPuntos] = useState<Puntos>(guardados ?? SIN_PUNTOS);
  const { enCurso, aviso, ejecutar } = useAccion();

  async function guardar(evento: FormEvent) {
    evento.preventDefault();
    await ejecutar("/api/equipo/bonus", { metodo: "PUT", cuerpo: { puntos } });
    alGuardar();
  }

  return (
    <form onSubmit={guardar} style={{ display: "block" }}>
      <RepartoDePuntos puntos={puntos} total={total} alCambiar={setPuntos} />
      <p aria-label="Stats con los puntos extra">
        {STATS.map((stat) => `${NOMBRE_STAT[stat]} ${base[stat] + puntos[stat]}`).join(" · ")}
      </p>
      <button type="submit" className="boton-principal" disabled={enCurso || repartidos(puntos) !== total}>
        Guardar los puntos extra
      </button>
      {guardados === null && (
        <p className="flojo">Si no los repartes a tiempo, se reparten solos: uno a cada stat.</p>
      )}
      <Aviso aviso={aviso} />
    </form>
  );
}

function MiGladiador({ gladiador }: { gladiador: GladiadorDelTorneo }) {
  return (
    <section>
      <h2>Tu gladiador</h2>
      <FichaDeGladiador gladiador={gladiador} />
      {gladiador.modeloPorDefecto && (
        <p>No enviasteis ningún modelo a tiempo: lucha con el modelo de reserva, que siempre ataca.</p>
      )}
      {gladiador.forjaPorDefecto && <p>No forjasteis a tiempo: lleva el equipo por defecto.</p>}
    </section>
  );
}

function Ronda({ ronda, datos }: { ronda: RondaDelTorneo; datos: DatosDelTorneoDeEquipo }) {
  const { ultimo } = ronda;
  return (
    <section>
      <h2>{nombreDeRonda(ronda.ronda)}</h2>
      {!ronda.participantes.includes(datos.equipoId) && (
        <p>Tu gladiador no juega esta ronda: se quedó en la anterior.</p>
      )}
      <p>
        {ronda.subrondasJugadas === 0
          ? "Todavía no se ha jugado ninguna subronda."
          : ronda.completa
            ? `Se han jugado las ${ronda.totalSubrondas} subrondas.`
            : `Subronda ${ronda.subrondasJugadas} de ${ronda.totalSubrondas}.`}
      </p>
      <Clasificacion ronda={ronda} gladiadores={datos.gladiadores} miEquipoId={datos.equipoId} />
      {ultimo && (
        <>
          <h3>{ultimo.esDesempate ? `Desempate ${ultimo.subronda}` : `Subronda ${ultimo.subronda}`}</h3>
          <ResultadosDeCombates combates={ultimo.combates} gladiadores={datos.gladiadores} />
        </>
      )}
    </section>
  );
}

/** El torneo visto por un equipo: su gladiador, la clasificación, los puntos extra y el podio. */
export function TorneoDeEquipo() {
  const { datos, error, cargando, recargar } = useDatos<DatosDelTorneoDeEquipo>("/api/equipo/torneo", {
    cadaMs: 5000,
    entrada: "/",
  });
  const mio = datos?.gladiadores.find((gladiador) => gladiador.equipoId === datos.equipoId);
  const puesto = datos?.ranking ? datos.ranking.indexOf(datos.equipoId) + 1 : 0;

  return (
    <main>
      <h1>Torneo</h1>
      {cargando && <p>Cargando…</p>}
      {error && (
        <p role="alert" className="aviso aviso-error">
          {error}
        </p>
      )}
      {datos && (
        <>
          <p>{datos.mensaje}</p>
          {datos.plan.length === 0 ? (
            <p>El torneo empieza cuando los profes cierren el mercado.</p>
          ) : (
            <p>{fraseDelPlan(datos.plan)}</p>
          )}

          {datos.ranking && (
            <section>
              <h2>Clasificación final</h2>
              {puesto > 0 && (
                <p>
                  Tu gladiador ha quedado en el puesto {puesto} de {datos.ranking.length}.
                </p>
              )}
              <Podio ranking={datos.ranking} gladiadores={datos.gladiadores} miEquipoId={datos.equipoId} />
            </section>
          )}

          {datos.puntosExtra && (
            <section>
              <h2>Puntos extra</h2>
              {datos.misPuntosExtra.clasificado && mio ? (
                <>
                  <p>
                    🎉 ¡Tu gladiador se ha clasificado! Reparte {datos.puntosExtra.porRepartir} puntos extra antes
                    de que empiece la siguiente ronda.
                  </p>
                  <RepartoDePuntosExtra
                    key={datos.fase}
                    base={{
                      fuerza: mio.stats.fuerza - (datos.misPuntosExtra.puntos?.fuerza ?? 0),
                      velocidad: mio.stats.velocidad - (datos.misPuntosExtra.puntos?.velocidad ?? 0),
                      defensa: mio.stats.defensa - (datos.misPuntosExtra.puntos?.defensa ?? 0),
                    }}
                    guardados={datos.misPuntosExtra.puntos}
                    total={datos.puntosExtra.porRepartir}
                    alGuardar={recargar}
                  />
                </>
              ) : (
                <p>Tu gladiador no se ha clasificado: no tiene puntos extra que repartir.</p>
              )}
            </section>
          )}

          {mio && <MiGladiador gladiador={mio} />}
          {datos.ronda && <Ronda ronda={datos.ronda} datos={datos} />}
        </>
      )}
    </main>
  );
}
