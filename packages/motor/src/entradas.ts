/**
 * Entradas del modelo: el vector de 46 columnas de docs/contratos.md §2.
 * El notebook construye el mismo vector con `preparar_entradas(df)`.
 * Cambiar algo aquí es cambiar el contrato: se acuerda antes con el dataset y el notebook.
 */
import { ACCIONES, NOMBRES_ARMADURAS, NOMBRES_ARMAS, type VistaTurno } from "./tipos";

/** Valor de las columnas de texto cuando no hay dato: el león no lleva equipo y al principio no hay acciones. */
const NINGUNA = "ninguna";

/** Acciones anteriores del rival que ve el modelo. */
const ULTIMAS_DEL_RIVAL = 3;
/** Acciones anteriores propias que ve el modelo. */
const ULTIMAS_MIAS = 2;

const NUMERICAS = [
  "mi_fuerza",
  "mi_velocidad",
  "mi_defensa",
  "mi_vida_pct",
  "rival_fuerza",
  "rival_velocidad",
  "rival_defensa",
  "rival_vida_pct",
  "turno",
  "rival_es_leon",
] as const;

const ACCIONES_O_NINGUNA = [...ACCIONES, NINGUNA] as const;

/** Grupos one-hot, en el orden del contrato: [prefijo de la columna, valores posibles]. */
const GRUPOS: ReadonlyArray<readonly [string, readonly string[]]> = [
  ["mi_arma", NOMBRES_ARMAS],
  ["mi_armadura", NOMBRES_ARMADURAS],
  ["rival_arma", [...NOMBRES_ARMAS, NINGUNA]],
  ["rival_armadura", [...NOMBRES_ARMADURAS, NINGUNA]],
  ...Array.from(
    { length: ULTIMAS_DEL_RIVAL },
    (_, i) => [`rival_ult_${i + 1}`, ACCIONES_O_NINGUNA] as const,
  ),
  ...Array.from({ length: ULTIMAS_MIAS }, (_, i) => [`mi_ult_${i + 1}`, ACCIONES_O_NINGUNA] as const),
];

/** Nombres de las 46 columnas, en el orden exacto en que las recibe el modelo. */
export const COLUMNAS: readonly string[] = [
  ...NUMERICAS,
  ...GRUPOS.flatMap(([prefijo, valores]) => valores.map((valor) => `${prefijo}_${valor}`)),
];

function oneHot(valores: readonly string[], valor: string): number[] {
  return valores.map((posible) => (posible === valor ? 1 : 0));
}

/**
 * Una fila limpia del dataset (docs/contratos.md §1): nombre de columna → valor,
 * como texto (recién leída del CSV) o como número.
 */
export type FilaDataset = Record<string, string | number>;

/**
 * Convierte una fila limpia del dataset en el vector que recibe el modelo.
 * Hace lo mismo que `preparar_entradas(df)` del notebook, fila a fila.
 * Lanza un error si la fila no está limpia (valores vacíos, texto sin normalizar…).
 */
export function entradasDeFila(fila: FilaDataset): number[] {
  const numeros = NUMERICAS.map((columna) => {
    const valor = fila[columna];
    const numero = typeof valor === "string" && valor.trim() !== "" ? Number(valor) : valor;
    if (typeof numero !== "number" || !Number.isFinite(numero)) {
      throw new Error(`La fila no tiene un número válido en «${columna}».`);
    }
    return numero;
  });

  const unos = GRUPOS.flatMap(([columna, valores]) => {
    const valor = fila[columna];
    if (typeof valor !== "string" || !valores.includes(valor)) {
      throw new Error(`La fila no tiene un valor válido en «${columna}».`);
    }
    return oneHot(valores, valor);
  });

  return [...numeros, ...unos];
}

/** Convierte lo que ve un gladiador en un turno en el vector que recibe su modelo. */
export function construirEntradas(vista: VistaTurno): number[] {
  const { turno, yo, rival } = vista;
  if (yo.arma === null || yo.armadura === null) {
    throw new Error("El gladiador que decide con un modelo tiene que llevar arma y armadura.");
  }

  const textos: string[] = [
    yo.arma,
    yo.armadura,
    rival.arma ?? NINGUNA,
    rival.armadura ?? NINGUNA,
    ...Array.from({ length: ULTIMAS_DEL_RIVAL }, (_, i) => rival.ultimas[i] ?? NINGUNA),
    ...Array.from({ length: ULTIMAS_MIAS }, (_, i) => yo.ultimas[i] ?? NINGUNA),
  ];

  return [
    yo.stats.fuerza,
    yo.stats.velocidad,
    yo.stats.defensa,
    yo.vidaPct,
    rival.stats.fuerza,
    rival.stats.velocidad,
    rival.stats.defensa,
    rival.vidaPct,
    turno,
    rival.esLeon ? 1 : 0,
    ...GRUPOS.flatMap(([, valores], i) => oneHot(valores, textos[i] ?? NINGUNA)),
  ];
}
