"use client";

import { useState, type FormEvent } from "react";
import { hora, nota } from "./textos";
import type { DatosDeBiblioteca, DatosDeEquipo, ModeloDeBiblioteca } from "./tipos";
import { Aviso, useAccion } from "./use-accion";
import { useDatos } from "./use-datos";

/** Cada cuánto se mira si ha llegado un modelo nuevo desde el notebook. */
const CADA_MS = 5000;

interface PropsDeFila {
  modelo: ModeloDeBiblioteca;
  puedeCambiar: boolean;
  ocupado: boolean;
  alRenombrar: (modelo: ModeloDeBiblioteca, nombre: string) => void;
  alActivar: (modelo: ModeloDeBiblioteca) => void;
}

function FilaDeModelo({ modelo, puedeCambiar, ocupado, alRenombrar, alActivar }: PropsDeFila) {
  // Lo que se está escribiendo no se pisa cuando la lista se actualiza sola.
  const [nombre, setNombre] = useState(modelo.nombre);

  function guardar(evento: FormEvent) {
    evento.preventDefault();
    alRenombrar(modelo, nombre);
  }

  return (
    <tr className={modelo.activo ? "mio" : undefined}>
      <td>#{modelo.numero}</td>
      <td>
        {puedeCambiar ? (
          <form onSubmit={guardar}>
            <input
              aria-label={`Nombre del modelo #${modelo.numero}`}
              value={nombre}
              onChange={(evento) => setNombre(evento.target.value)}
              maxLength={60}
            />
            <button type="submit" disabled={ocupado} aria-label={`Guardar el nombre del modelo #${modelo.numero}`}>
              Guardar
            </button>
          </form>
        ) : (
          modelo.nombre
        )}
      </td>
      <td>{modelo.nombreAlgoritmo}</td>
      <td>{hora(modelo.creadoEn)}</td>
      <td className="numero">{nota(modelo.aciertoNotebook)}</td>
      <td className="numero">{nota(modelo.notaTestOculto)}</td>
      <td>
        {modelo.activo ? (
          "✅ Activo"
        ) : puedeCambiar ? (
          <button
            type="button"
            disabled={ocupado}
            onClick={() => alActivar(modelo)}
            aria-label={`Usar el modelo #${modelo.numero}`}
          >
            Usar este
          </button>
        ) : (
          ""
        )}
      </td>
    </tr>
  );
}

/** Biblioteca: todos los modelos que ha enviado el equipo. Aquí se renombran y se elige el activo. */
export function Biblioteca() {
  const equipo = useDatos<DatosDeEquipo>("/api/equipo", { cadaMs: CADA_MS, entrada: "/" });
  const biblioteca = useDatos<DatosDeBiblioteca>("/api/equipo/modelos", { cadaMs: CADA_MS });
  const { enCurso, aviso, ejecutar } = useAccion();

  async function renombrar(modelo: ModeloDeBiblioteca, nombre: string) {
    await ejecutar(`/api/equipo/modelos/${modelo.id}`, { metodo: "PATCH", cuerpo: { nombre } });
    await biblioteca.recargar();
  }

  async function activar(modelo: ModeloDeBiblioteca) {
    await ejecutar("/api/equipo/modelo-activo", { metodo: "PUT", cuerpo: { modeloId: modelo.id } });
    await biblioteca.recargar();
  }

  const puedeCambiar = equipo.datos?.permisos.forja ?? false;
  const cerrado = equipo.datos !== null && !puedeCambiar && equipo.datos.fase !== "preparacion";
  const modelos = biblioteca.datos?.modelos ?? [];

  return (
    <main>
      <h1>Modelos</h1>
      {biblioteca.cargando && <p>Cargando…</p>}
      {(biblioteca.error ?? equipo.error) && (
        <p role="alert" className="aviso aviso-error">
          {biblioteca.error ?? equipo.error}
        </p>
      )}
      {biblioteca.datos && <p>{biblioteca.datos.mensaje}</p>}
      {cerrado && <p>El mercado está cerrado: los modelos ya no se pueden cambiar.</p>}
      <Aviso aviso={aviso} />

      {biblioteca.datos && modelos.length === 0 && (
        <p>Entrena un modelo en el notebook y envíalo con tu código de equipo: aparecerá aquí.</p>
      )}
      {modelos.length > 0 && (
        <>
          <div className="tabla">
            <table>
              <thead>
                <tr>
                  <th>N.º</th>
                  <th>Nombre</th>
                  <th>Algoritmo</th>
                  <th>Hora</th>
                  <th className="numero">Acierto en el notebook</th>
                  <th className="numero">Nota en el test oculto</th>
                  <th>Activo</th>
                </tr>
              </thead>
              <tbody>
                {modelos.map((modelo) => (
                  <FilaDeModelo
                    key={modelo.id}
                    modelo={modelo}
                    puedeCambiar={puedeCambiar}
                    ocupado={enCurso}
                    alRenombrar={renombrar}
                    alActivar={activar}
                  />
                ))}
              </tbody>
            </table>
          </div>
          <p className="flojo">
            El modelo activo es el que lucha en el sparring y el que se llevará al torneo cuando se cierre el
            mercado.
          </p>
        </>
      )}
    </main>
  );
}
