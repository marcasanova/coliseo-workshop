/**
 * Decisores que no son modelos: el león, las personalidades del dataset y los bots de sparring.
 *
 * Todos devuelven toda la probabilidad en una acción y respetan la fatiga, así que
 * el motor ejecuta siempre la acción que piden.
 *
 * Consumo de azar por decisión: un valor para el ruido y, si salta el ruido, otro
 * para elegir la acción. El Imprevisible consume uno solo.
 */
import type { Azar } from "./azar";
import { construirEntradas } from "./entradas";
import { predecir, validarModelo, type ModeloJson } from "./evaluador";
import { accionesPermitidas } from "./fatiga";
import { CONTRA, LEON, PERSONALIDAD } from "./reglas";
import type { Accion, Decisor, Probabilidades, VistaTurno } from "./tipos";

export const PERSONALIDADES = ["agresivo", "bruto", "prudente", "calculador", "imprevisible"] as const;
export type Personalidad = (typeof PERSONALIDADES)[number];

/**
 * Lo que quiere hacer un gladiador, por orden de preferencia.
 * Se ejecuta la primera que la fatiga permita; si no queda ninguna, Atacar.
 */
type Patron = (vista: VistaTurno) => readonly Accion[];

function soloUna(accion: Accion): Probabilidades {
  return { atacar: 0, fuerte: 0, defender: 0, [accion]: 1 };
}

/** Convierte un patrón en un decisor con ruido que respeta la fatiga. */
function conRuido(patron: Patron, ruido: number): Decisor {
  return (vista: VistaTurno, azar: Azar) => {
    const permitidas = accionesPermitidas(vista.yo.ultimas);
    if (azar.ocurre(ruido)) {
      return soloUna(azar.elegir(permitidas));
    }
    const accion = patron(vista).find((deseada) => permitidas.includes(deseada));
    return soloUna(accion ?? "atacar");
  };
}

const PATRONES: Record<Exclude<Personalidad, "imprevisible">, Patron> = {
  /** Ataca casi siempre; remata con el Fuerte cuando el rival está débil. */
  agresivo: ({ rival }) =>
    rival.vidaPct < PERSONALIDAD.agresivoRemataCon ? ["fuerte", "atacar"] : ["atacar"],

  /** Alterna Fuerte y Atacar; con poca vida, Fuerte siempre que puede. */
  bruto: ({ yo }) => {
    const anterior = yo.ultimas[0];
    const tocaFuerte = anterior === undefined || anterior === "atacar";
    return tocaFuerte || yo.vidaPct < PERSONALIDAD.brutoPocaVida ? ["fuerte", "atacar"] : ["atacar"];
  },

  /** Defiende con poca vida o tras recibir un Fuerte; ataca después de defender dos veces. */
  prudente: ({ yo, rival }) => {
    const seCubre = yo.vidaPct < PERSONALIDAD.prudenteSeCubreCon || rival.ultimas[0] === "fuerte";
    return seCubre ? ["defender", "atacar"] : ["atacar"];
  },

  /**
   * Repite lo que le funcionó; si no, contrarresta la última acción del rival.
   * Las dos cosas son la misma jugada: lo que le funcionó es justo lo que contrarresta
   * la última acción del rival. En el primer turno, sin nada que leer, ataca.
   */
  calculador: ({ rival }) => {
    const suya = rival.ultimas[0];
    return suya === undefined ? ["atacar"] : [CONTRA[suya], "atacar"];
  },
};

/**
 * Decisor de una de las personalidades del dataset histórico.
 * `ruido` es la probabilidad de cambiar la decisión por una acción al azar (por defecto, 25 %).
 * El Imprevisible elige siempre al azar entre las acciones permitidas.
 */
export function personalidad(tipo: Personalidad, opciones: { ruido?: number } = {}): Decisor {
  if (tipo === "imprevisible") {
    return (vista, azar) => soloUna(azar.elegir(accionesPermitidas(vista.yo.ultimas)));
  }
  return conRuido(PATRONES[tipo], opciones.ruido ?? PERSONALIDAD.ruido);
}

/** El león: ciclo fijo Atacar → Atacar → Fuerte, con un 15 % de ruido. */
export function leon(): Decisor {
  const patron: Patron = ({ turno }) => {
    const accion = LEON.ciclo[(turno - 1) % LEON.ciclo.length] ?? "atacar";
    return [accion, "atacar"];
  };
  return conRuido(patron, LEON.ruido);
}

/**
 * Decisor de un gladiador que juega con un modelo entrenado: en cada turno convierte
 * lo que ve en las 46 entradas y devuelve las probabilidades del modelo. No usa azar.
 * Lanza un error si el modelo no es válido.
 */
export function decisorDeModelo(modelo: ModeloJson): Decisor {
  const resultado = validarModelo(modelo);
  if (!resultado.ok) {
    throw new Error(resultado.mensaje);
  }
  return (vista) => predecir(resultado.modelo, construirEntradas(vista));
}

/**
 * Bot de sparring difícil: juega con el modelo de referencia, el de los profes, entrenado
 * con datos limpios. El modelo se pasa desde fuera para que el motor no dependa de ningún archivo.
 */
export function botDificil(modeloDeReferencia: ModeloJson): Decisor {
  return decisorDeModelo(modeloDeReferencia);
}

/** Bot de sparring fácil: el Agresivo sin ruido. Muy predecible. */
export function botFacil(): Decisor {
  return personalidad("agresivo", { ruido: 0 });
}

/**
 * Bot de sparring medio: el Prudente con ruido.
 * No es el Calculador: como contrarresta la última acción del rival, gana casi siempre a
 * los modelos (eligen siempre su acción más probable, así que son previsibles) y pierde
 * contra quien juega al azar. Con él, entrenar un modelo no servía para ganarle.
 */
export function botMedio(): Decisor {
  return personalidad("prudente");
}
