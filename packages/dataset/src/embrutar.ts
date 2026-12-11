// Ensucia el dataset limpio para que los alumnos aprendan a limpiarlo (docs/dataset.md §5).
//
// Cuatro problemas, cada uno con una historia fácil de contar y una sola forma de arreglarlo:
//   1. Duplicados      «un escriba apuntó dos veces algunos combates»     → drop_duplicates()
//   2. Texto desigual  «unos escribían "hacha", otros "HACHA " o "Hacha"» → .str.strip().str.lower()
//   3. Vacíos          «el escriba se olvidó de apuntar»                  → rellenar o eliminar
//   4. Imposibles      «una vida del 250 % no puede existir»              → filtrar por rangos
//
// La trampa: los duplicados son sobre todo combates GANADOS CON HACHA, así que con los
// datos sucios parece que la hacha es la mejor arma. Al quitar duplicados, la ventaja desaparece.

import type { Azar } from "@coliseo/motor";
import type { Fila, FilaLimpia } from "./columnas";

/** Cuánta suciedad meter. Valores (ajustables) con la validación de dataset.md §8. */
export const SUCIEDAD = {
  duplicados: {
    /**
     * Parte de los combates que se copian enteros. Con las armas del 10/12 hace falta el 13 %
     * para que la hacha salga primera con unos 5 puntos de ventaja (con el 4 % quedaba segunda).
     * Si cambian las reglas, lo avisa el test de la trampa de `publico.test.ts`.
     */
    proporcionCombates: 0.13,
    /** Parte de esas copias que son combates ganados con hacha (la trampa). */
    sesgoHacha: 0.85,
    /** Cuántas veces se copia cada combate elegido. */
    copias: 1,
  },
  texto: {
    /** Parte de los valores de arma y armadura que se escriben mal. */
    proporcion: 0.15,
  },
  vacios: {
    mi_vida_pct: 0.03,
    rival_vida_pct: 0.03,
    rival_velocidad: 0.03,
    /** Sin esta columna no hay etiqueta: los alumnos eliminarán esas filas. */
    accion_rival: 0.01,
  },
  imposibles: {
    /** Parte de las filas con un valor imposible. */
    proporcion: 0.005,
  },
} as const;

export type ConfigSuciedad = typeof SUCIEDAD;

/** Columnas donde el texto aparece escrito de varias formas. */
export const COLUMNAS_TEXTO_SUCIO: (keyof FilaLimpia)[] = ["mi_arma", "rival_arma", "mi_armadura", "rival_armadura"];

/** Formas de escribir mal un valor. Todas se arreglan con strip() + lower(). */
const VARIANTES: ((v: string) => string)[] = [
  (v) => v.charAt(0).toUpperCase() + v.slice(1), // Hacha
  (v) => ` ${v}`, // " hacha"
  (v) => `${v.toUpperCase()} `, // "HACHA "
  (v) => v.toUpperCase(), // HACHA
];

/** Valores imposibles: exagerados a propósito para que se vean a simple vista. */
const IMPOSIBLES: [keyof FilaLimpia, number][] = [
  ["mi_vida_pct", 250],
  ["mi_vida_pct", -10],
  ["mi_fuerza", 999],
];

export interface InformeSuciedad {
  combatesDuplicados: number;
  combatesDuplicadosConHacha: number;
  filasDuplicadas: number;
  /** Valores de texto mal escritos, por columna. */
  textos: Record<string, number>;
  /** Celdas vacías, por columna. */
  vacios: Record<string, number>;
  /** Filas con algún valor imposible. */
  imposibles: number;
}

export function embrutar(
  limpias: readonly FilaLimpia[],
  azar: Azar,
  config: ConfigSuciedad = SUCIEDAD,
): { filas: Fila[]; informe: InformeSuciedad } {
  // 1. Elegir qué combates se duplicarán (sobre los datos limpios, para saber quién ganó con hacha).
  const { elegidos, conHacha } = elegirCombatesDuplicados(limpias, azar, config);

  // 2. Ensuciar cada fila (texto, vacíos e imposibles). Es una copia: las limpias no se tocan.
  const sucias = limpias.map((fila) => ensuciarFila(fila, azar, config));

  // 3. Montar el resultado: cada combate elegido aparece otra vez justo después del original,
  //    con las MISMAS filas ya sucias, para que drop_duplicates() las detecte.
  const filas: Fila[] = [];
  let filasDuplicadas = 0;
  for (let i = 0; i < sucias.length; i++) {
    filas.push(sucias[i]!);
    const id = limpias[i]!.id_combate;
    const ultimaDelCombate = limpias[i + 1]?.id_combate !== id;
    if (ultimaDelCombate && elegidos.has(id)) {
      const delCombate = sucias.filter((_, j) => limpias[j]!.id_combate === id);
      for (let c = 0; c < config.duplicados.copias; c++) {
        filas.push(...delCombate.map((f) => ({ ...f })));
        filasDuplicadas += delCombate.length;
      }
    }
  }

  return {
    filas,
    informe: {
      combatesDuplicados: elegidos.size,
      combatesDuplicadosConHacha: conHacha,
      filasDuplicadas,
      ...contarSuciedad(filas, config),
    },
  };
}

function elegirCombatesDuplicados(limpias: readonly FilaLimpia[], azar: Azar, config: ConfigSuciedad) {
  const todos = [...new Set(limpias.map((f) => f.id_combate))];
  const ganadosConHacha = new Set(
    limpias.filter((f) => f.mi_arma === "hacha" && f.resultado_combate === "victoria").map((f) => f.id_combate),
  );
  const total = Math.round(config.duplicados.proporcionCombates * todos.length);
  const deHacha = Math.min(Math.round(total * config.duplicados.sesgoHacha), ganadosConHacha.size);

  const elegidosHacha = barajar(azar, [...ganadosConHacha]).slice(0, deHacha);
  const otros = barajar(azar, todos.filter((id) => !ganadosConHacha.has(id))).slice(0, total - deHacha);
  return { elegidos: new Set([...elegidosHacha, ...otros]), conHacha: elegidosHacha.length };
}

function ensuciarFila(limpia: FilaLimpia, azar: Azar, config: ConfigSuciedad): Fila {
  const fila: Fila = { ...limpia };

  for (const col of COLUMNAS_TEXTO_SUCIO) {
    const valor = fila[col];
    if (typeof valor === "string" && azar.ocurre(config.texto.proporcion)) fila[col] = azar.elegir(VARIANTES)(valor);
  }

  for (const [col, p] of Object.entries(config.vacios)) {
    if (azar.ocurre(p)) fila[col as keyof Fila] = null;
  }

  if (azar.ocurre(config.imposibles.proporcion)) {
    const posibles = IMPOSIBLES.filter(([col]) => fila[col] !== null);
    if (posibles.length > 0) {
      const [col, valor] = azar.elegir(posibles);
      fila[col] = valor;
    }
  }
  return fila;
}

function contarSuciedad(filas: readonly Fila[], config: ConfigSuciedad) {
  const textos: Record<string, number> = {};
  for (const col of COLUMNAS_TEXTO_SUCIO) {
    textos[col] = filas.filter((f) => {
      const v = f[col];
      return typeof v === "string" && v !== v.trim().toLowerCase();
    }).length;
  }
  const vacios: Record<string, number> = {};
  for (const col of Object.keys(config.vacios)) {
    vacios[col] = filas.filter((f) => f[col as keyof Fila] === null).length;
  }
  const imposibles = filas.filter((f) =>
    IMPOSIBLES.some(([col, valor]) => f[col] === valor),
  ).length;
  return { textos, vacios, imposibles };
}

/** Devuelve una copia desordenada (Fisher-Yates), usando el azar con semilla. */
function barajar<T>(azar: Azar, lista: readonly T[]): T[] {
  const copia = [...lista];
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(azar.siguiente() * (i + 1));
    [copia[i], copia[j]] = [copia[j]!, copia[i]!];
  }
  return copia;
}
