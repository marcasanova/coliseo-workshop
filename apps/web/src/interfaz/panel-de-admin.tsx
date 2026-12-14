"use client";

import { useState, type FormEvent } from "react";
import { faseAnterior, NOMBRE_FASE } from "@/servidor/fases";
import { pasoSiguiente, preguntaDeVuelta } from "./admin-textos";
import type { OpcionesDePeticion } from "./api";
import { confirmar } from "./navegar";
import { NOMBRE_ARMA, NOMBRE_ARMADURA, NOMBRE_STAT, nota, STATS } from "./textos";
import type { DatosDelTorneo, EquipoDeAdmin, GladiadorDelTorneo, ModeloDeAdmin } from "./tipos";
import { fraseDelPlan, nombreDeRonda } from "./torneo-textos";
import { buscador, Clasificacion, Podio, ResultadosDeCombates } from "./torneo-vistas";
import { Aviso, useAccion } from "./use-accion";
import { useDatos } from "./use-datos";

const CADA_MS = 5000;

/** Hace algo en la API, preguntando antes si hace falta. Devuelve si ha ido bien. */
type Hacer = (ruta: string, opciones: OpcionesDePeticion, pregunta: string | null) => Promise<boolean>;

// El taller -----------------------------------------------------------------------------------

function Taller({ torneo, ocupado, hacer }: { torneo: DatosDelTorneo; ocupado: boolean; hacer: Hacer }) {
  const paso = pasoSiguiente(torneo.siguiente);
  const anterior = faseAnterior(torneo.fase);

  return (
    <section className="taller">
      <h2>Taller</h2>
      <p>
        Fase: <strong>{torneo.nombreFase}</strong>
      </p>
      <p>{torneo.mensaje}</p>
      <p className="flojo">
        La arena es la pantalla que ve la clase en el proyector: se pone al día sola con cada paso que das aquí.{" "}
        <a href="/arena" target="_blank" rel="noopener noreferrer">
          Abrir la pantalla del proyector
        </a>
      </p>
      {torneo.plan.length > 0 && <p className="flojo">{fraseDelPlan(torneo.plan)}</p>}
      {paso ? (
        <p>
          <button
            type="button"
            className="boton-principal"
            disabled={ocupado}
            onClick={() => hacer(paso.ruta, { metodo: paso.metodo, cuerpo: paso.cuerpo }, paso.pregunta)}
          >
            {paso.boton}
          </button>
        </p>
      ) : (
        <p>
          {torneo.fase === "premios"
            ? "El taller ha terminado: no queda ningún paso."
            : "Ahora mismo no hay ningún paso que dar."}
        </p>
      )}
      {anterior && (
        <p>
          <button
            type="button"
            className="boton-secundario"
            disabled={ocupado}
            onClick={() =>
              hacer("/api/admin/fase", { metodo: "PUT", cuerpo: { fase: anterior } }, preguntaDeVuelta(anterior))
            }
          >
            Volver a: {NOMBRE_FASE[anterior]}
          </button>
        </p>
      )}
    </section>
  );
}

// El torneo -----------------------------------------------------------------------------------

function TablaDeGladiadores({ gladiadores }: { gladiadores: readonly GladiadorDelTorneo[] }) {
  return (
    <div className="tabla">
      <table aria-label="Gladiadores">
        <thead>
          <tr>
            <th>Gladiador</th>
            <th>Equipo</th>
            <th>Arma y armadura</th>
            <th>{STATS.map((stat) => NOMBRE_STAT[stat]).join(" / ")}</th>
            <th>Modelo</th>
            <th>Avisos</th>
          </tr>
        </thead>
        <tbody>
          {gladiadores.map((gladiador) => (
            <tr key={gladiador.equipoId}>
              <td>{gladiador.nombre}</td>
              <td>{gladiador.equipo}</td>
              <td>
                {NOMBRE_ARMA[gladiador.arma]}, {NOMBRE_ARMADURA[gladiador.armadura].toLowerCase()}
              </td>
              <td>{STATS.map((stat) => gladiador.stats[stat]).join(" / ")}</td>
              <td>
                {gladiador.modelo.numero === null ? "" : `#${gladiador.modelo.numero} `}
                {gladiador.modelo.nombre}
              </td>
              <td>
                {[gladiador.modeloPorDefecto ? "Modelo de reserva" : "", gladiador.forjaPorDefecto ? "Forja por defecto" : ""]
                  .filter(Boolean)
                  .join(" · ")}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Torneo({ torneo }: { torneo: DatosDelTorneo }) {
  const { ronda, puntosExtra, ranking, gladiadores } = torneo;
  if (gladiadores.length === 0) {
    return null;
  }
  const busca = buscador(gladiadores);
  const repartoDe = (equipoId: string) => puntosExtra?.repartidos.find((uno) => uno.equipoId === equipoId);

  return (
    <section>
      <h2>Torneo</h2>
      {ranking && (
        <>
          <h3>Clasificación final</h3>
          <Podio ranking={ranking} gladiadores={gladiadores} />
        </>
      )}
      {puntosExtra && (
        <>
          <h3>Puntos extra</h3>
          <ul aria-label="Puntos extra">
            {puntosExtra.clasificados.map((equipoId) => {
              const reparto = repartoDe(equipoId);
              return (
                <li key={equipoId}>
                  {busca.nombre(equipoId)} ({busca.equipo(equipoId)}):{" "}
                  {reparto
                    ? `${STATS.map((stat) => `+${reparto.puntos[stat]} ${NOMBRE_STAT[stat]}`).join(", ")}.`
                    : "todavía no ha repartido."}
                </li>
              );
            })}
          </ul>
          <p className="flojo">
            Al empezar la siguiente ronda, a quien no haya repartido se le pone un punto en cada stat.
          </p>
        </>
      )}
      {ronda && (
        <>
          <h3>
            {nombreDeRonda(ronda.ronda)}:{" "}
            {ronda.subrondasJugadas === 0
              ? "sin empezar"
              : ronda.completa
                ? `jugadas las ${ronda.totalSubrondas} subrondas`
                : `subronda ${ronda.subrondasJugadas} de ${ronda.totalSubrondas}`}
          </h3>
          <Clasificacion ronda={ronda} gladiadores={gladiadores} />
          {ronda.ultimo && (
            <>
              <h3>
                {ronda.ultimo.esDesempate ? `Desempate ${ronda.ultimo.subronda}` : `Subronda ${ronda.ultimo.subronda}`}
              </h3>
              <ResultadosDeCombates combates={ronda.ultimo.combates} gladiadores={gladiadores} />
            </>
          )}
        </>
      )}
      <h3>Gladiadores</h3>
      <TablaDeGladiadores gladiadores={gladiadores} />
    </section>
  );
}

// Los equipos ---------------------------------------------------------------------------------

/**
 * El código de un equipo, oculto hasta pulsar «Ver», con un botón para copiarlo y mandárselo.
 * Oculto por si se proyecta el panel sin querer: con el código de otro se entra como él.
 */
function CodigoDeEquipo({ equipo }: { equipo: EquipoDeAdmin }) {
  const [boton, setBoton] = useState("Copiar");
  const [visible, setVisible] = useState(false);
  if (!equipo.codigo) {
    return <>—</>;
  }
  const codigo = equipo.codigo;

  async function copiar() {
    try {
      await navigator.clipboard.writeText(codigo);
      setBoton("Copiado");
    } catch {
      setBoton("No se ha podido copiar");
    }
  }

  return (
    <>
      {visible ? <code>{codigo}</code> : <span className="codigo-oculto">••••••••</span>}{" "}
      <button
        type="button"
        className="boton-secundario"
        onClick={() => setVisible(!visible)}
        aria-label={`${visible ? "Ocultar" : "Ver"} el código de ${equipo.nombre}`}
      >
        {visible ? "Ocultar" : "Ver"}
      </button>{" "}
      <button
        type="button"
        className="boton-secundario"
        onClick={() => void copiar()}
        onBlur={() => setBoton("Copiar")}
        aria-label={`Copiar el código de ${equipo.nombre}`}
      >
        {boton}
      </button>
    </>
  );
}

interface PropsDeEquipos {
  equipos: readonly EquipoDeAdmin[];
  ocupado: boolean;
  alCrear: (nombre: string) => Promise<boolean>;
  alPedirCodigo: (equipo: EquipoDeAdmin) => void;
  alBorrar: (equipo: EquipoDeAdmin) => void;
}

function Equipos({ equipos, ocupado, alCrear, alPedirCodigo, alBorrar }: PropsDeEquipos) {
  const [nombre, setNombre] = useState("");

  async function crear(evento: FormEvent) {
    evento.preventDefault();
    const enviado = nombre;
    if (await alCrear(enviado)) {
      // Se vacía solo si sigue el nombre enviado: puede que ya estén escribiendo el siguiente.
      setNombre((actual) => (actual === enviado ? "" : actual));
    }
  }

  return (
    <section>
      <h2>Equipos</h2>
      <form onSubmit={crear}>
        <label htmlFor="equipo-nuevo">Nombre del equipo nuevo</label>
        <input
          id="equipo-nuevo"
          value={nombre}
          onChange={(evento) => setNombre(evento.target.value)}
          maxLength={40}
          autoComplete="off"
        />
        <button type="submit" disabled={ocupado}>
          Crear equipo
        </button>
      </form>
      {equipos.length === 0 ? (
        <p>Todavía no hay equipos.</p>
      ) : (
        <div className="tabla">
          <table aria-label="Equipos">
            <thead>
              <tr>
                <th>Equipo</th>
                <th>Código</th>
                <th className="numero">Modelos</th>
                <th>Modelo activo</th>
                <th>Gladiador</th>
                <th className="numero">Sparring</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {equipos.map((equipo) => (
                <tr key={equipo.id}>
                  <td>{equipo.nombre}</td>
                  <td>
                    <CodigoDeEquipo key={equipo.codigo} equipo={equipo} />
                  </td>
                  <td className="numero">{equipo.modelos}</td>
                  <td>{equipo.modeloActivo ? `#${equipo.modeloActivo.numero} ${equipo.modeloActivo.nombre}` : "—"}</td>
                  <td>{equipo.forja ? `${equipo.forja.nombre} (${equipo.forja.arma}, ${equipo.forja.armadura})` : "—"}</td>
                  <td className="numero">{equipo.combatesDeSparring}</td>
                  <td>
                    <button
                      type="button"
                      disabled={ocupado}
                      onClick={() => alPedirCodigo(equipo)}
                      aria-label={`Código nuevo para ${equipo.nombre}`}
                    >
                      Código nuevo
                    </button>{" "}
                    <button
                      type="button"
                      className="boton-peligro"
                      disabled={ocupado}
                      onClick={() => alBorrar(equipo)}
                      aria-label={`Borrar el equipo ${equipo.nombre}`}
                    >
                      Borrar
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="flojo">
        Los códigos están ocultos por si se proyecta esta pantalla: «Ver» enseña uno y «Copiar» lo copia sin
        enseñarlo, para mandárselo. «Código nuevo» cambia el código de un equipo y el anterior deja de valer.
      </p>
    </section>
  );
}

// Los modelos ---------------------------------------------------------------------------------

function Modelos({
  modelos,
  ocupado,
  alRecalcular,
}: {
  modelos: readonly ModeloDeAdmin[];
  ocupado: boolean;
  alRecalcular: () => void;
}) {
  return (
    <section>
      <h2>Modelos</h2>
      {modelos.length === 0 ? (
        <p>Todavía no ha llegado ningún modelo.</p>
      ) : (
        <div className="tabla">
          <table aria-label="Modelos">
            <thead>
              <tr>
                <th>Equipo</th>
                <th>N.º</th>
                <th>Nombre</th>
                <th>Algoritmo</th>
                <th className="numero">Acierto en el notebook</th>
                <th className="numero">Nota en el test oculto</th>
                <th>Activo</th>
              </tr>
            </thead>
            <tbody>
              {modelos.map((modelo) => (
                <tr key={modelo.id}>
                  <td>{modelo.equipo}</td>
                  <td>#{modelo.numero}</td>
                  <td>{modelo.nombre}</td>
                  <td>{modelo.nombreAlgoritmo}</td>
                  <td className="numero">{nota(modelo.aciertoNotebook)}</td>
                  <td className="numero">{nota(modelo.notaTestOculto)}</td>
                  <td>{modelo.activo ? "✅" : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p>
        <button type="button" disabled={ocupado} onClick={alRecalcular}>
          Recalcular las notas
        </button>
      </p>
      <p className="flojo">
        La nota es el acierto del modelo en el test oculto: combates que los equipos no han visto. Pulsa el botón
        después de subir o cambiar el test oculto: los modelos que llegaron antes no tienen nota.
      </p>
    </section>
  );
}

// El panel ------------------------------------------------------------------------------------

const REINICIO = "¿Reiniciar el taller? Se borran los modelos, las forjas, el sparring y el torneo, y se vuelve a la preparación.";
const REINICIO_DEL_TORNEO =
  "¿Reiniciar solo el torneo? Se borran los combates, la clasificación y los puntos extra. " +
  "Se quedan los equipos, los modelos, las forjas y el sparring, y se vuelve a «Mercado cerrado».";

/** Panel de admin: lleva el taller de fase en fase y enseña cómo va todo. */
export function PanelDeAdmin() {
  const torneo = useDatos<DatosDelTorneo>("/api/admin/torneo", { cadaMs: CADA_MS, entrada: "/admin/entrar" });
  const equipos = useDatos<{ equipos: EquipoDeAdmin[] }>("/api/admin/equipos", { cadaMs: CADA_MS });
  const modelos = useDatos<{ modelos: ModeloDeAdmin[] }>("/api/admin/modelos", { cadaMs: CADA_MS });
  const { enCurso, aviso, ejecutar } = useAccion();

  const recargar = () => Promise.all([torneo.recargar(), equipos.recargar(), modelos.recargar()]);

  const hacer: Hacer = async (ruta, opciones, pregunta) => {
    if (pregunta && !confirmar(pregunta)) {
      return false;
    }
    const respuesta = await ejecutar(ruta, opciones);
    await recargar();
    return respuesta.ok;
  };

  const borrar = (equipo: EquipoDeAdmin) =>
    hacer(
      `/api/admin/equipos/${equipo.id}`,
      { metodo: "DELETE" },
      `¿Borrar el equipo «${equipo.nombre}»? Se borran también sus modelos, su forja y su sparring.`,
    );

  const reiniciar = (conservarEquipos: boolean) =>
    hacer(
      "/api/admin/reiniciar",
      { metodo: "POST", cuerpo: { conservarEquipos } },
      `${REINICIO} ${conservarEquipos ? "Los equipos y sus códigos se conservan." : "También se borran los equipos y sus códigos."}`,
    );

  const reiniciarTorneo = () =>
    hacer("/api/admin/reiniciar", { metodo: "POST", cuerpo: { soloTorneo: true } }, REINICIO_DEL_TORNEO);

  const error = torneo.error ?? equipos.error ?? modelos.error;

  return (
    <main className="admin">
      <h1>Panel de admin</h1>
      {torneo.cargando && <p>Cargando…</p>}
      {error && (
        <p role="alert" className="aviso aviso-error">
          {error}
        </p>
      )}
      {torneo.datos && <Taller torneo={torneo.datos} ocupado={enCurso} hacer={hacer} />}
      <Aviso aviso={aviso} />
      {torneo.datos && <Torneo torneo={torneo.datos} />}
      {equipos.datos && (
        <Equipos
          equipos={equipos.datos.equipos}
          ocupado={enCurso}
          alCrear={(nombre) => hacer("/api/admin/equipos", { metodo: "POST", cuerpo: { nombre } }, null)}
          alPedirCodigo={(equipo) =>
            void hacer(
              `/api/admin/equipos/${equipo.id}/codigo`,
              { metodo: "POST" },
              `¿Dar un código nuevo a «${equipo.nombre}»? El que tienen ahora dejará de valer.`,
            )
          }
          alBorrar={(equipo) => void borrar(equipo)}
        />
      )}
      {modelos.datos && (
        <Modelos
          modelos={modelos.datos.modelos}
          ocupado={enCurso}
          alRecalcular={() => void hacer("/api/admin/modelos/notas", { metodo: "POST" }, null)}
        />
      )}

      <section>
        <h2>Reiniciar</h2>
        <p>Para volver a jugar el torneo con los mismos gladiadores, o para dejar el taller como al principio.</p>
        <p>
          <button type="button" disabled={enCurso} onClick={() => void reiniciarTorneo()}>
            Reiniciar solo el torneo
          </button>
        </p>
        <p className="flojo">
          Se borran los combates, la clasificación y los puntos extra. Se quedan los equipos, los modelos, las forjas y
          el sparring, y se vuelve a «Mercado cerrado».
        </p>
        <p>
          <button type="button" className="boton-peligro" disabled={enCurso} onClick={() => void reiniciar(true)}>
            Reiniciar conservando los equipos
          </button>{" "}
          <button type="button" className="boton-peligro" disabled={enCurso} onClick={() => void reiniciar(false)}>
            Reiniciar y borrar los equipos
          </button>
        </p>
      </section>
    </main>
  );
}
