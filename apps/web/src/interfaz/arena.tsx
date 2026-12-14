"use client";

import { useState } from "react";
import { rondaDeFase } from "@/servidor/fases";
import { claveDeCombates, tituloDeRonda } from "./arena-textos";
import { Combate } from "./combate";
import { AZUL, aspectoDe, LEON, Personaje, ROJO, type Aspecto } from "./personaje";
import type { DatosDelTorneo, RondaDelTorneo } from "./tipos";
import { fraseDelPlan } from "./torneo-textos";
import { buscador, Cajon, Clasificacion, FichaDeGladiador, Podio, ResultadosDeCombates } from "./torneo-vistas";
import { useAvisosDelTorneo } from "./use-avisos-del-torneo";
import { useDatos } from "./use-datos";

/** Sondeo de respaldo, por si Realtime se cae: lo normal es que el aviso llegue al momento. */
const CADA_MS = 15000;

/** Lo que ya se ha visto de la tanda de combates que hay en pantalla. */
interface Visto {
  /** La tanda (`claveDeCombates`) de la que es esto: si llega otra, se empieza de cero. */
  clave: string | null;
  terminados: string[];
  saltado: boolean;
  /** Cambia al repetir, para que los combates vuelvan a empezar. */
  vuelta: number;
}

const NADA_VISTO: Visto = { clave: null, terminados: [], saltado: false, vuelta: 0 };

/** «Lobo, Hiena y Oso» */
function enumerar(nombres: readonly string[]): string {
  return nombres.length <= 1 ? nombres.join("") : `${nombres.slice(0, -1).join(", ")} y ${nombres[nombres.length - 1]}`;
}

function RondaEnLaArena({ ronda, datos }: { ronda: RondaDelTorneo; datos: DatosDelTorneo }) {
  const [visto, setVisto] = useState<Visto>(NADA_VISTO);
  const busca = buscador(datos.gladiadores);
  const clave = claveDeCombates(ronda);
  const combates = ronda.ultimo?.combates ?? [];
  const animables = combates.filter((combate) => combate.registro);
  const aspecto = (equipoId: string | null): Aspecto => {
    const gladiador = equipoId === null ? undefined : busca.gladiador(equipoId);
    return equipoId === null ? LEON : gladiador ? aspectoDe(gladiador) : ROJO;
  };

  // Lo visto solo vale para la tanda de la que es: una tanda nueva empieza sin nada visto.
  const actual = visto.clave === clave ? visto : { ...NADA_VISTO, clave };
  const acabados = actual.saltado || animables.every((combate) => actual.terminados.includes(combate.id));

  if (!ronda.ultimo) {
    return (
      <>
        <h1>{tituloDeRonda(ronda)}</h1>
        <p>Luchan: {enumerar(ronda.participantes.map(busca.nombre))}.</p>
      </>
    );
  }

  return (
    <>
      <h1>{tituloDeRonda(ronda)}</h1>
      {actual.saltado ? (
        <ResultadosDeCombates combates={combates} gladiadores={datos.gladiadores} />
      ) : (
        <div className="arena-duelos" data-duelos={animables.length}>
          {animables.map((combate) => (
            <Combate
              key={`${clave}-${actual.vuelta}-${combate.id}`}
              registro={combate.registro!}
              nombres={{ a: busca.nombre(combate.a), b: combate.b === null ? "León" : busca.nombre(combate.b) }}
              aspecto={{ a: aspecto(combate.a), b: aspecto(combate.b) }}
              controles={false}
              compacto
              alTerminar={() =>
                setVisto((anterior) => {
                  const base = anterior.clave === clave ? anterior : { ...NADA_VISTO, clave };
                  return { ...base, terminados: [...base.terminados, combate.id] };
                })
              }
            />
          ))}
        </div>
      )}
      <p className="no-imprimir">
        {acabados ? (
          <button type="button" onClick={() => setVisto({ clave, terminados: [], saltado: false, vuelta: actual.vuelta + 1 })}>
            Repetir los combates
          </button>
        ) : (
          <button type="button" onClick={() => setVisto({ ...actual, saltado: true })}>
            Saltar los combates
          </button>
        )}
      </p>
      {acabados && (
        <>
          <h2>Clasificación</h2>
          <Clasificacion ronda={ronda} gladiadores={datos.gladiadores} />
        </>
      )}
    </>
  );
}

function PuntosExtraEnLaArena({ datos }: { datos: DatosDelTorneo & { puntosExtra: NonNullable<DatosDelTorneo["puntosExtra"]> } }) {
  const busca = buscador(datos.gladiadores);
  const { puntosExtra } = datos;
  const haRepartido = (equipoId: string) => puntosExtra.repartidos.some((uno) => uno.equipoId === equipoId);

  return (
    <>
      <h1>Puntos extra</h1>
      <p>Los clasificados reparten {puntosExtra.porRepartir} puntos extra entre Fuerza, Velocidad y Defensa.</p>
      <ul aria-label="Clasificados" className="podio clasificados">
        {puntosExtra.clasificados.map((equipoId) => {
          const gladiador = busca.gladiador(equipoId);
          return (
            <li key={equipoId} className={haRepartido(equipoId) ? "listo" : undefined}>
              {gladiador && <Personaje aspecto={aspectoDe(gladiador)} />}
              <span>
                {haRepartido(equipoId) ? "✅" : "⏳"} {busca.nombre(equipoId)} ({busca.equipo(equipoId)})
              </span>
            </li>
          );
        })}
      </ul>
      {datos.ronda && (
        <>
          <h2>Clasificación</h2>
          <Clasificacion ronda={datos.ronda} gladiadores={datos.gladiadores} />
        </>
      )}
    </>
  );
}

function Pantalla({ datos }: { datos: DatosDelTorneo }) {
  if (datos.ranking) {
    return (
      <>
        <h1>🏆 Premios</h1>
        <Cajon ranking={datos.ranking} gladiadores={datos.gladiadores} />
        <Podio ranking={datos.ranking} gladiadores={datos.gladiadores} />
      </>
    );
  }
  if (datos.puntosExtra) {
    return <PuntosExtraEnLaArena datos={{ ...datos, puntosExtra: datos.puntosExtra }} />;
  }
  if (datos.ronda && rondaDeFase(datos.fase) !== null) {
    return <RondaEnLaArena ronda={datos.ronda} datos={datos} />;
  }
  if (datos.gladiadores.length > 0) {
    return (
      <>
        <h1>Los gladiadores</h1>
        <p>{fraseDelPlan(datos.plan)}</p>
        <div className="cromos">
          {datos.gladiadores.map((gladiador) => (
            <FichaDeGladiador key={gladiador.equipoId} gladiador={gladiador} />
          ))}
        </div>
      </>
    );
  }
  return (
    <>
      <div className="portada">
        <h1>Coliseo</h1>
      </div>
      <p>{datos.mensaje}</p>
      <div className="portada-duelo" aria-hidden="true">
        <Personaje aspecto={ROJO} />
        <Personaje aspecto={LEON} mirando="izquierda" />
        <Personaje aspecto={AZUL} mirando="izquierda" />
      </div>
    </>
  );
}

/** La arena: la pantalla del proyector. Anima las subrondas en cuanto el admin las lanza. */
export function Arena() {
  const { datos, error, cargando, recargar } = useDatos<DatosDelTorneo>("/api/arena/subronda", {
    cadaMs: CADA_MS,
    entrada: "/admin/entrar",
  });
  useAvisosDelTorneo(() => void recargar());

  return (
    <main className="arena">
      {cargando && <p>Cargando…</p>}
      {error && (
        <p role="alert" className="aviso aviso-error">
          {error}
        </p>
      )}
      {datos && <Pantalla datos={datos} />}
    </main>
  );
}
