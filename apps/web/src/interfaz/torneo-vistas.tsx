"use client";

/** Piezas del torneo que comparten la página del equipo, el panel de admin y la arena. */
import { aspectoDe, Personaje } from "./personaje";
import { NOMBRE_ARMA, NOMBRE_ARMADURA, NOMBRE_STAT, STATS } from "./textos";
import type { CombateDelTorneo, GladiadorDelTorneo, RondaDelTorneo } from "./tipos";
import { fraseDeCombate, medallaDePuesto } from "./torneo-textos";

/** Para buscar a un gladiador por su equipo. */
export function buscador(gladiadores: readonly GladiadorDelTorneo[]) {
  const porEquipo = new Map(gladiadores.map((gladiador) => [gladiador.equipoId, gladiador]));
  return {
    gladiador: (equipoId: string) => porEquipo.get(equipoId),
    nombre: (equipoId: string) => porEquipo.get(equipoId)?.nombre ?? "?",
    equipo: (equipoId: string) => porEquipo.get(equipoId)?.equipo ?? "?",
  };
}

interface PropsDeClasificacion {
  ronda: RondaDelTorneo;
  gladiadores: readonly GladiadorDelTorneo[];
  /** El equipo que está mirando: su fila se resalta. */
  miEquipoId?: string;
}

/** Clasificación de la ronda: los que pasan, marcados. */
export function Clasificacion({ ronda, gladiadores, miEquipoId }: PropsDeClasificacion) {
  const busca = buscador(gladiadores);
  const { plazas } = ronda;

  return (
    <>
      <div className="tabla">
        <table aria-label="Clasificación">
          <thead>
            <tr>
              <th className="numero">Puesto</th>
              <th>Gladiador</th>
              <th>Equipo</th>
              <th className="numero">Puntos</th>
              <th className="numero">V</th>
              <th className="numero">E</th>
              <th className="numero">D</th>
            </tr>
          </thead>
          <tbody>
            {ronda.clasificacion.map((fila, posicion) => {
              const clases = [
                fila.equipoId === miEquipoId ? "mio" : "",
                plazas !== null && posicion < plazas ? "pasa" : "",
              ].filter(Boolean);
              return (
                <tr key={fila.equipoId} className={clases.join(" ") || undefined}>
                  <td className="numero">{posicion + 1}</td>
                  <td>{busca.nombre(fila.equipoId)}</td>
                  <td>{busca.equipo(fila.equipoId)}</td>
                  <td className="numero">{fila.puntos}</td>
                  <td className="numero">{fila.victorias}</td>
                  <td className="numero">{fila.empates}</td>
                  <td className="numero">{fila.derrotas}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="flojo">
        {plazas === null ? "Quien acabe primero gana el torneo." : `Pasan a la siguiente ronda los ${plazas} primeros.`}
      </p>
      {ronda.desempatesPendientes.map((empatados) => (
        <p key={empatados.join("-")}>
          ⚖️ Empate por resolver con un desempate: {empatados.map(busca.nombre).join(", ")}.
        </p>
      ))}
    </>
  );
}

/** Los combates de la última subronda (o del último desempate), en una frase cada uno. */
export function ResultadosDeCombates({
  combates,
  gladiadores,
}: {
  combates: readonly CombateDelTorneo[];
  gladiadores: readonly GladiadorDelTorneo[];
}) {
  const busca = buscador(gladiadores);
  return (
    <ul aria-label="Resultados">
      {combates.map((combate) => (
        <li key={combate.id}>{fraseDeCombate(combate, busca.nombre)}</li>
      ))}
    </ul>
  );
}

/** Clasificación final del torneo, del primero al último. */
export function Podio({
  ranking,
  gladiadores,
  miEquipoId,
}: {
  ranking: readonly string[];
  gladiadores: readonly GladiadorDelTorneo[];
  miEquipoId?: string;
}) {
  const busca = buscador(gladiadores);
  return (
    <ol aria-label="Clasificación final" className="podio">
      {ranking.map((equipoId, posicion) => (
        <li key={equipoId}>
          {equipoId === miEquipoId ? (
            <strong>
              {medallaDePuesto(posicion + 1)} {busca.nombre(equipoId)} ({busca.equipo(equipoId)})
            </strong>
          ) : (
            <>
              {medallaDePuesto(posicion + 1)} {busca.nombre(equipoId)} ({busca.equipo(equipoId)})
            </>
          )}
        </li>
      ))}
    </ol>
  );
}

/** Los tres primeros, subidos al cajón. Es un adorno: la clasificación entera va en el `Podio`. */
export function Cajon({ ranking, gladiadores }: { ranking: readonly string[]; gladiadores: readonly GladiadorDelTorneo[] }) {
  const busca = buscador(gladiadores);
  return (
    <div className="cajon" aria-hidden="true">
      {ranking.slice(0, 3).map((equipoId, posicion) => {
        const gladiador = busca.gladiador(equipoId);
        return (
          <div key={equipoId} className={`cajon-puesto cajon-${posicion + 1}`}>
            <p className="cajon-nombre">{busca.nombre(equipoId)}</p>
            {gladiador && <Personaje aspecto={aspectoDe(gladiador)} mirando={posicion === 2 ? "izquierda" : "derecha"} />}
            <div className="cajon-escalon">{posicion + 1}</div>
          </div>
        );
      })}
    </div>
  );
}

/** Un gladiador del torneo: su dibujo, stats y el modelo con el que lucha. */
export function FichaDeGladiador({ gladiador }: { gladiador: GladiadorDelTorneo }) {
  const { modelo } = gladiador;
  return (
    <div role="group" aria-label={gladiador.nombre} className="cromo">
      <Personaje aspecto={aspectoDe(gladiador)} />
      <div>
        <h3>{gladiador.nombre}</h3>
        <p>
          {NOMBRE_ARMA[gladiador.arma]} y armadura {NOMBRE_ARMADURA[gladiador.armadura].toLowerCase()}.
        </p>
        <p>{STATS.map((stat) => `${NOMBRE_STAT[stat]} ${gladiador.stats[stat]}`).join(" · ")}</p>
        <p>
          Modelo: {modelo.numero === null ? "" : `#${modelo.numero} `}«{modelo.nombre}».
        </p>
        {gladiador.grito && <p className="cromo-grito">«{gladiador.grito}»</p>}
      </div>
    </div>
  );
}
