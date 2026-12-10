/**
 * Evaluador de modelos: valida y ejecuta el JSON `coliseo-modelo/1` de docs/contratos.md §3.
 *
 * `predecir` debe dar las mismas probabilidades que `predict_proba` de scikit-learn
 * para el modelo exportado (ver la paridad en docs/calidad.md).
 */
import { COLUMNAS } from "./entradas";
import { ACCIONES, type Probabilidades } from "./tipos";

export const FORMATO_MODELO = "coliseo-modelo/1";

export const ALGORITMOS = ["arbol", "bosque", "boosting"] as const;
export type Algoritmo = (typeof ALGORITMOS)[number];

/** Nombre de cada algoritmo para los mensajes. */
export const NOMBRE_ALGORITMO: Record<Algoritmo, string> = {
  arbol: "Árbol de decisión",
  bosque: "Random Forest",
  boosting: "Gradient Boosting",
};

/**
 * Límites de docs/contratos.md §3. `estimadores` es `n_estimators`: árboles en un bosque,
 * rondas en un boosting (cada ronda tiene un árbol por clase).
 */
export const LIMITES_MODELO: Record<Algoritmo, { estimadores: number; profundidad: number }> = {
  arbol: { estimadores: 1, profundidad: 8 },
  bosque: { estimadores: 50, profundidad: 8 },
  boosting: { estimadores: 100, profundidad: 3 },
};

/** Tamaño máximo del JSON de un modelo: 2 MB. Lo comprueba la API al recibirlo. */
export const MAX_BYTES_MODELO = 2 * 1024 * 1024;

/** Un árbol en listas paralelas por nodo, como `tree_` de scikit-learn. El nodo 0 es la raíz. */
export interface ArbolJson {
  /** Índice de la columna que mira el nodo; -1 si es una hoja. */
  feature: number[];
  umbral: number[];
  /** Hijo si `x[feature] <= umbral`; -1 en las hojas. */
  izq: number[];
  /** Hijo si `x[feature] > umbral`; -1 en las hojas. */
  der: number[];
  /** Probabilidades de las 3 clases (árbol y bosque) o un solo número (boosting). */
  valor: number[][];
}

export interface ModeloJson {
  formato: typeof FORMATO_MODELO;
  nombre?: string;
  algoritmo: Algoritmo;
  columnas: string[];
  clases: string[];
  arboles: ArbolJson[];
  boosting?: { tasa_aprendizaje: number; inicial: number[] } | null;
  metricas?: Record<string, unknown>;
  parametros?: Record<string, unknown>;
}

export type ResultadoValidacion =
  | { ok: true; modelo: ModeloJson }
  | {
      ok: false;
      /** `formato`: JSON mal formado (400). `esquema` y `limites`: no vale para la arena (422). */
      error: "formato" | "esquema" | "limites";
      /** En castellano, para enseñárselo tal cual al alumno. */
      mensaje: string;
    };

const N_CLASES = ACCIONES.length;
/** Margen al comprobar que las probabilidades de una hoja suman 1. */
const TOLERANCIA_SUMA = 1e-6;

class Rechazo extends Error {
  constructor(
    readonly error: "formato" | "esquema" | "limites",
    mensaje: string,
  ) {
    super(mensaje);
  }
}

function malFormado(detalle: string): Rechazo {
  return new Rechazo("formato", `❌ El modelo no tiene el formato esperado: ${detalle}.`);
}

function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null && !Array.isArray(valor);
}

function esNumero(valor: unknown): valor is number {
  return typeof valor === "number" && Number.isFinite(valor);
}

function esListaDeNumeros(valor: unknown, longitud?: number): valor is number[] {
  return (
    Array.isArray(valor) &&
    valor.every(esNumero) &&
    (longitud === undefined || valor.length === longitud)
  );
}

function mismaLista(a: readonly unknown[], b: readonly unknown[]): boolean {
  return a.length === b.length && a.every((valor, i) => valor === b[i]);
}

/** Comprueba la forma de un árbol y devuelve su profundidad. `numero` empieza en 1, para los mensajes. */
function validarArbol(arbol: unknown, numero: number, esBoosting: boolean): number {
  const mal = (detalle: string) => malFormado(`el árbol ${numero} está mal formado (${detalle})`);

  if (!esObjeto(arbol)) {
    throw mal("tiene que ser un objeto");
  }
  const { feature, umbral, izq, der, valor } = arbol;
  if (
    !Array.isArray(feature) ||
    !Array.isArray(umbral) ||
    !Array.isArray(izq) ||
    !Array.isArray(der) ||
    !Array.isArray(valor)
  ) {
    throw mal("faltan «feature», «umbral», «izq», «der» o «valor»");
  }
  const nodos = feature.length;
  if (nodos === 0) {
    throw mal("no tiene nodos");
  }
  if ([umbral, izq, der, valor].some((lista) => lista.length !== nodos)) {
    throw mal("las listas no tienen la misma longitud");
  }

  // Profundidad de cada nodo al que se llega desde la raíz (-1 = no se llega).
  const profundidad = new Array<number>(nodos).fill(-1);
  profundidad[0] = 0;
  let maxima = 0;

  for (let i = 0; i < nodos; i++) {
    const columna: unknown = feature[i];
    if (typeof columna !== "number" || !Number.isInteger(columna) || columna < -1 || columna >= COLUMNAS.length) {
      throw mal(`el nodo ${i} mira una columna que no existe`);
    }
    if (!esNumero(umbral[i])) {
      throw mal(`el umbral del nodo ${i} no es un número`);
    }

    const esHoja = columna === -1;
    const hijos: unknown[] = [izq[i], der[i]];
    if (esHoja) {
      if (hijos.some((hijo) => hijo !== -1)) {
        throw mal(`el nodo ${i} es una hoja y no puede tener hijos`);
      }
    } else {
      for (const hijo of hijos) {
        // Los hijos siempre van después del padre, como en scikit-learn: así no puede haber ciclos.
        if (typeof hijo !== "number" || !Number.isInteger(hijo) || hijo <= i || hijo >= nodos) {
          throw mal(`los hijos del nodo ${i} no son válidos`);
        }
        const aqui = profundidad[i] ?? -1;
        if (aqui >= 0) {
          profundidad[hijo] = Math.max(profundidad[hijo] ?? -1, aqui + 1);
          maxima = Math.max(maxima, aqui + 1);
        }
      }
    }

    const v: unknown = valor[i];
    if (esBoosting) {
      if (!esListaDeNumeros(v, 1)) {
        throw mal(`el valor del nodo ${i} tiene que ser un solo número`);
      }
    } else {
      if (!esListaDeNumeros(v, N_CLASES) || v.some((p) => p < 0)) {
        throw mal(`el nodo ${i} no tiene las probabilidades de las ${N_CLASES} clases`);
      }
      const suma = v.reduce((total, p) => total + p, 0);
      if (esHoja && Math.abs(suma - 1) > TOLERANCIA_SUMA) {
        throw mal(`las probabilidades del nodo ${i} no suman 1`);
      }
    }
  }
  return maxima;
}

function validar(json: unknown): ModeloJson {
  if (!esObjeto(json)) {
    throw malFormado("tiene que ser un objeto JSON");
  }
  for (const campo of ["formato", "algoritmo", "columnas", "clases", "arboles"]) {
    if (json[campo] === undefined || json[campo] === null) {
      throw malFormado(`falta «${campo}»`);
    }
  }
  const { formato, nombre, algoritmo, columnas, clases, arboles, boosting, metricas, parametros } = json;

  if (formato !== FORMATO_MODELO) {
    throw malFormado(`«formato» tiene que ser «${FORMATO_MODELO}»`);
  }
  const tipo = ALGORITMOS.find((posible) => posible === algoritmo);
  if (tipo === undefined) {
    throw malFormado("«algoritmo» tiene que ser «arbol», «bosque» o «boosting»");
  }
  if (nombre !== undefined && nombre !== null && typeof nombre !== "string") {
    throw malFormado("«nombre» tiene que ser un texto");
  }
  for (const [campo, valor] of [
    ["metricas", metricas],
    ["parametros", parametros],
  ] as const) {
    if (valor !== undefined && valor !== null && !esObjeto(valor)) {
      throw malFormado(`«${campo}» tiene que ser un objeto`);
    }
  }

  if (!Array.isArray(columnas)) {
    throw malFormado("«columnas» tiene que ser una lista");
  }
  if (!mismaLista(columnas, COLUMNAS)) {
    throw new Rechazo(
      "esquema",
      "❌ Las columnas no coinciden con las de la arena. Usa preparar_entradas().",
    );
  }
  if (!Array.isArray(clases)) {
    throw malFormado("«clases» tiene que ser una lista");
  }
  if (!mismaLista(clases, ACCIONES)) {
    throw new Rechazo(
      "esquema",
      "❌ Las clases no coinciden con las de la arena: tienen que ser «atacar», «fuerte» y «defender», en ese orden.",
    );
  }

  if (!Array.isArray(arboles) || arboles.length === 0) {
    throw malFormado("«arboles» tiene que ser una lista con al menos un árbol");
  }

  const esBoosting = tipo === "boosting";
  if (esBoosting) {
    if (
      !esObjeto(boosting) ||
      !esNumero(boosting.tasa_aprendizaje) ||
      !esListaDeNumeros(boosting.inicial, N_CLASES)
    ) {
      throw malFormado(
        `en un boosting, «boosting» tiene que llevar «tasa_aprendizaje» e «inicial» con ${N_CLASES} números`,
      );
    }
    if (arboles.length % N_CLASES !== 0) {
      throw malFormado(`un boosting tiene que tener ${N_CLASES} árboles por ronda`);
    }
  } else if (boosting !== undefined && boosting !== null) {
    throw malFormado("«boosting» solo se usa con el algoritmo «boosting»");
  }
  if (tipo === "arbol" && arboles.length !== 1) {
    throw malFormado("un modelo «arbol» tiene que tener un solo árbol");
  }

  const limites = LIMITES_MODELO[tipo];
  const estimadores = esBoosting ? arboles.length / N_CLASES : arboles.length;
  if (estimadores > limites.estimadores) {
    throw new Rechazo(
      "limites",
      `❌ El modelo supera los límites de la arena: un ${NOMBRE_ALGORITMO[tipo]} puede tener como máximo ` +
        `${limites.estimadores} ${esBoosting ? "rondas" : "árboles"} y este tiene ${estimadores}. Baja n_estimators.`,
    );
  }

  arboles.forEach((arbol, i) => {
    const profundidad = validarArbol(arbol, i + 1, esBoosting);
    if (profundidad > limites.profundidad) {
      throw new Rechazo(
        "limites",
        `❌ El modelo supera los límites de la arena: un ${NOMBRE_ALGORITMO[tipo]} puede tener como máximo ` +
          `profundidad ${limites.profundidad} y este tiene ${profundidad}. Baja max_depth.`,
      );
    }
  });

  // Todo comprobado: el JSON tiene la forma de un ModeloJson.
  return json as unknown as ModeloJson;
}

/**
 * Comprueba que un JSON recibido es un modelo válido para la arena.
 * Nunca lanza: si algo falla, devuelve el motivo con un mensaje en castellano.
 */
export function validarModelo(json: unknown): ResultadoValidacion {
  try {
    return { ok: true, modelo: validar(json) };
  } catch (error) {
    if (error instanceof Rechazo) {
      return { ok: false, error: error.error, mensaje: error.message };
    }
    return {
      ok: false,
      error: "formato",
      mensaje: "❌ El modelo no tiene el formato esperado.",
    };
  }
}

/** Recorre un árbol con las entradas `x` y devuelve el valor de la hoja a la que llega. */
function valorDeLaHoja(arbol: ArbolJson, x: readonly number[]): readonly number[] {
  let nodo = 0;
  // En un árbol válido se llega a una hoja en menos pasos que nodos tiene.
  for (let pasos = 0; pasos < arbol.feature.length; pasos++) {
    const columna = arbol.feature[nodo] ?? -1;
    if (columna < 0) {
      return arbol.valor[nodo] ?? [];
    }
    // Misma regla que scikit-learn: menor o igual va a la izquierda.
    const aLaIzquierda = (x[columna] ?? Number.NaN) <= (arbol.umbral[nodo] ?? Number.NaN);
    nodo = (aLaIzquierda ? arbol.izq[nodo] : arbol.der[nodo]) ?? -1;
    if (nodo < 0) {
      break;
    }
  }
  throw new Error("El árbol del modelo no es válido: no se llega a ninguna hoja.");
}

function aProbabilidades(valores: readonly number[]): Probabilidades {
  return {
    atacar: valores[0] ?? 0,
    fuerte: valores[1] ?? 0,
    defender: valores[2] ?? 0,
  };
}

/**
 * Probabilidad de cada acción según el modelo, para un vector de 46 entradas.
 * El modelo tiene que haber pasado antes por `validarModelo`.
 */
export function predecir(modelo: ModeloJson, x: readonly number[]): Probabilidades {
  if (x.length !== COLUMNAS.length) {
    throw new Error(`El modelo necesita ${COLUMNAS.length} entradas y ha recibido ${x.length}.`);
  }

  if (modelo.algoritmo === "boosting") {
    const { tasa_aprendizaje: tasa = 0, inicial = [] } = modelo.boosting ?? {};
    // Los árboles van ronda a ronda y clase a clase: índice = ronda · 3 + clase.
    const sumas = new Array<number>(N_CLASES).fill(0);
    modelo.arboles.forEach((arbol, i) => {
      const clase = i % N_CLASES;
      sumas[clase] = (sumas[clase] ?? 0) + (valorDeLaHoja(arbol, x)[0] ?? 0);
    });
    const raw = sumas.map((suma, clase) => (inicial[clase] ?? 0) + tasa * suma);
    // Softmax restando el máximo, para que no desborde con valores grandes.
    const maximo = Math.max(...raw);
    const exponenciales = raw.map((valor) => Math.exp(valor - maximo));
    const total = exponenciales.reduce((a, b) => a + b, 0);
    return aProbabilidades(exponenciales.map((valor) => valor / total));
  }

  // Árbol y bosque: media de las probabilidades de las hojas (con un árbol, la hoja tal cual).
  const sumas = new Array<number>(N_CLASES).fill(0);
  for (const arbol of modelo.arboles) {
    const hoja = valorDeLaHoja(arbol, x);
    for (let clase = 0; clase < N_CLASES; clase++) {
      sumas[clase] = (sumas[clase] ?? 0) + (hoja[clase] ?? 0);
    }
  }
  return aProbabilidades(sumas.map((suma) => suma / modelo.arboles.length));
}
