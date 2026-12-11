import { describe, expect, it } from "vitest";
import {
  COLUMNAS,
  predecir,
  validarModelo,
  type ArbolJson,
  type ModeloJson,
  type Probabilidades,
} from "../src/index";

/** Árbol del ejemplo de docs/contratos.md §3: decide según `rival_es_leon` (columna 9). */
const TOCON: ArbolJson = {
  feature: [9, -1, -1],
  umbral: [0.5, 0, 0],
  izq: [1, -1, -1],
  der: [2, -1, -1],
  valor: [
    [0.4, 0.3, 0.3],
    [0.7, 0.2, 0.1],
    [0.1, 0.1, 0.8],
  ],
};

/**
 * Árbol de profundidad 2:
 *   mi_vida_pct (3) <= 50 ?
 *     sí → rival_ult_1_atacar (26) <= 0,5 ? → hoja 2 : hoja 3
 *     no → hoja 4
 */
const PROFUNDO: ArbolJson = {
  feature: [3, 26, -1, -1, -1],
  umbral: [50, 0.5, 0, 0, 0],
  izq: [1, 2, -1, -1, -1],
  der: [4, 3, -1, -1, -1],
  valor: [
    [0.4, 0.3, 0.3],
    [0.3, 0.3, 0.4],
    [0.2, 0.6, 0.2],
    [0, 0.1, 0.9],
    [0.5, 0.25, 0.25],
  ],
};

/** Árbol de boosting con una sola hoja de valor `v`. */
function hoja(v: number): ArbolJson {
  return { feature: [-1], umbral: [0], izq: [-1], der: [-1], valor: [[v]] };
}

/** Árbol de boosting que da `siLeon` contra el león y `siNo` contra un gladiador. */
function toconBoosting(siNo: number, siLeon: number): ArbolJson {
  return {
    feature: [9, -1, -1],
    umbral: [0.5, 0, 0],
    izq: [1, -1, -1],
    der: [2, -1, -1],
    valor: [[0], [siNo], [siLeon]],
  };
}

/** Cadena de `niveles` preguntas seguidas: un árbol de esa profundidad. */
function cadena(niveles: number, valorHoja: number[] = [1, 0, 0]): ArbolJson {
  const nodos = 2 * niveles + 1;
  const arbol: ArbolJson = { feature: [], umbral: [], izq: [], der: [], valor: [] };
  for (let i = 0; i < nodos; i++) {
    const esPregunta = i % 2 === 0 && i < nodos - 1;
    arbol.feature.push(esPregunta ? 0 : -1);
    arbol.umbral.push(0);
    arbol.izq.push(esPregunta ? i + 1 : -1);
    arbol.der.push(esPregunta ? i + 2 : -1);
    arbol.valor.push(valorHoja);
  }
  return arbol;
}

function modelo(cambios: Partial<ModeloJson> = {}): ModeloJson {
  return {
    formato: "coliseo-modelo/1",
    nombre: "de-prueba",
    algoritmo: "arbol",
    columnas: [...COLUMNAS],
    clases: ["atacar", "fuerte", "defender"],
    arboles: [TOCON],
    boosting: null,
    metricas: { acierto_test: 0.52, filas_entrenamiento: 45000 },
    parametros: { max_depth: 1 },
    ...cambios,
  };
}

/** Vector de 46 ceros con las columnas indicadas cambiadas. */
function entradas(valores: Record<string, number> = {}): number[] {
  const x = COLUMNAS.map(() => 0);
  for (const [columna, valor] of Object.entries(valores)) {
    const i = COLUMNAS.indexOf(columna);
    if (i < 0) throw new Error(`Columna desconocida: ${columna}`);
    x[i] = valor;
  }
  return x;
}

function esperarCerca(obtenido: Probabilidades, esperado: [number, number, number]) {
  expect(obtenido.atacar).toBeCloseTo(esperado[0], 12);
  expect(obtenido.fuerte).toBeCloseTo(esperado[1], 12);
  expect(obtenido.defender).toBeCloseTo(esperado[2], 12);
}

function softmax(raw: number[]): [number, number, number] {
  const exps = raw.map((r) => Math.exp(r));
  const suma = exps.reduce((a, b) => a + b, 0);
  return exps.map((e) => e / suma) as [number, number, number];
}

describe("predecir: árbol", () => {
  it("devuelve las probabilidades de la hoja", () => {
    expect(predecir(modelo(), entradas())).toEqual({ atacar: 0.7, fuerte: 0.2, defender: 0.1 });
    expect(predecir(modelo(), entradas({ rival_es_leon: 1 }))).toEqual({
      atacar: 0.1,
      fuerte: 0.1,
      defender: 0.8,
    });
  });

  it("si x[feature] <= umbral va a la izquierda; si no, a la derecha", () => {
    const m = modelo({ arboles: [PROFUNDO] });
    expect(predecir(m, entradas({ mi_vida_pct: 50 })).fuerte).toBe(0.6); // 50 <= 50 → izq, y 0 <= 0,5 → izq
    expect(predecir(m, entradas({ mi_vida_pct: 50.01 })).atacar).toBe(0.5); // der
    expect(predecir(m, entradas({ mi_vida_pct: 10, rival_ult_1_atacar: 1 })).defender).toBe(0.9);
  });

  it("rechaza un vector que no tiene 46 números", () => {
    expect(() => predecir(modelo(), [1, 2, 3])).toThrow();
  });
});

describe("predecir: bosque", () => {
  it("hace la media de las hojas de todos los árboles", () => {
    const m = modelo({ algoritmo: "bosque", arboles: [TOCON, PROFUNDO, PROFUNDO] });
    // Sin león y con mi_vida_pct = 80: hojas [0,7 0,2 0,1], [0,5 0,25 0,25] y [0,5 0,25 0,25].
    esperarCerca(predecir(m, entradas({ mi_vida_pct: 80 })), [1.7 / 3, 0.7 / 3, 0.6 / 3]);
  });

  it("con un solo árbol es igual que el árbol", () => {
    const m = modelo({ algoritmo: "bosque", arboles: [TOCON] });
    expect(predecir(m, entradas())).toEqual({ atacar: 0.7, fuerte: 0.2, defender: 0.1 });
  });
});

describe("predecir: boosting", () => {
  it("suma inicial + tasa · hojas y aplica softmax", () => {
    const m = modelo({
      algoritmo: "boosting",
      boosting: { tasa_aprendizaje: 0.5, inicial: [0.1, 0.2, -0.3] },
      // Ronda 0: clases 0, 1 y 2. Ronda 1: clases 0, 1 y 2.
      arboles: [hoja(1), hoja(-2), hoja(0.5), toconBoosting(0.4, -3), hoja(0), hoja(1)],
    });
    esperarCerca(
      predecir(m, entradas()),
      softmax([0.1 + 0.5 * (1 + 0.4), 0.2 + 0.5 * (-2 + 0), -0.3 + 0.5 * (0.5 + 1)]),
    );
    esperarCerca(
      predecir(m, entradas({ rival_es_leon: 1 })),
      softmax([0.1 + 0.5 * (1 - 3), 0.2 + 0.5 * (-2 + 0), -0.3 + 0.5 * (0.5 + 1)]),
    );
  });

  it("las probabilidades suman 1 aunque los valores sean enormes", () => {
    const m = modelo({
      algoritmo: "boosting",
      boosting: { tasa_aprendizaje: 1, inicial: [0, 0, 0] },
      arboles: [hoja(900), hoja(-900), hoja(0)],
    });
    const p = predecir(m, entradas());
    expect(p.atacar).toBeCloseTo(1, 12);
    expect(p.atacar + p.fuerte + p.defender).toBeCloseTo(1, 12);
  });
});

describe("validarModelo: modelos correctos", () => {
  it("acepta un árbol, un bosque y un boosting", () => {
    expect(validarModelo(modelo())).toEqual({ ok: true, modelo: modelo() });
    expect(validarModelo(modelo({ algoritmo: "bosque", arboles: [TOCON, PROFUNDO] })).ok).toBe(true);
    expect(
      validarModelo(
        modelo({
          algoritmo: "boosting",
          boosting: { tasa_aprendizaje: 0.1, inicial: [0, 0, 0] },
          arboles: [hoja(1), hoja(2), toconBoosting(1, 2)],
        }),
      ).ok,
    ).toBe(true);
  });

  it("acepta un modelo sin nombre, métricas ni parámetros", () => {
    const minimo: Partial<ModeloJson> = modelo();
    delete minimo.nombre;
    delete minimo.metricas;
    delete minimo.parametros;
    delete minimo.boosting;
    expect(validarModelo(minimo).ok).toBe(true);
  });

  it("acepta los límites exactos", () => {
    expect(validarModelo(modelo({ arboles: [cadena(8)] })).ok).toBe(true);
    expect(
      validarModelo(modelo({ algoritmo: "bosque", arboles: Array.from({ length: 50 }, () => TOCON) })).ok,
    ).toBe(true);
    expect(
      validarModelo(
        modelo({
          algoritmo: "boosting",
          boosting: { tasa_aprendizaje: 0.1, inicial: [0, 0, 0] },
          arboles: Array.from({ length: 300 }, () => cadena(3, [0.1])),
        }),
      ).ok,
    ).toBe(true);
  });
});

describe("validarModelo: rechazos", () => {
  /** Comprueba que el modelo se rechaza con ese tipo de error y que el mensaje contiene el texto. */
  function rechaza(json: unknown, error: "formato" | "esquema" | "limites", texto: string) {
    const resultado = validarModelo(json);
    expect(resultado.ok).toBe(false);
    if (resultado.ok) return;
    expect(resultado.error).toBe(error);
    expect(resultado.mensaje).toContain(texto);
    expect(resultado.mensaje.startsWith("❌ ")).toBe(true);
  }
  const sin = (campo: keyof ModeloJson) => {
    const copia: Partial<ModeloJson> = modelo();
    delete copia[campo];
    return copia;
  };

  it("lo que no es un objeto", () => {
    for (const json of [null, undefined, 3, "hola", [modelo()]]) {
      rechaza(json, "formato", "tiene que ser un objeto");
    }
  });

  it("campos que faltan", () => {
    rechaza(sin("formato"), "formato", "falta «formato»");
    rechaza(sin("algoritmo"), "formato", "falta «algoritmo»");
    rechaza(sin("columnas"), "formato", "falta «columnas»");
    rechaza(sin("clases"), "formato", "falta «clases»");
    expect(validarModelo(sin("arboles"))).toEqual({
      ok: false,
      error: "formato",
      mensaje: "❌ El modelo no tiene el formato esperado: falta «arboles».",
    });
  });

  it("formato o algoritmo desconocidos", () => {
    rechaza(modelo({ formato: "coliseo-modelo/2" as never }), "formato", "«coliseo-modelo/1»");
    rechaza(modelo({ algoritmo: "red-neuronal" as never }), "formato", "«algoritmo»");
  });

  it("nombre que no es un texto", () => {
    rechaza(modelo({ nombre: 7 as never }), "formato", "«nombre»");
  });

  it("columnas distintas a las del esquema", () => {
    const mensaje = "❌ Las columnas no coinciden con las de la arena. Usa preparar_entradas().";
    const desordenadas = [...COLUMNAS];
    [desordenadas[0], desordenadas[1]] = [desordenadas[1] ?? "", desordenadas[0] ?? ""];
    for (const columnas of [desordenadas, COLUMNAS.slice(0, 45), [...COLUMNAS, "extra"], []]) {
      expect(validarModelo(modelo({ columnas }))).toEqual({ ok: false, error: "esquema", mensaje });
    }
    rechaza(modelo({ columnas: "mi_fuerza" as never }), "formato", "«columnas»");
  });

  it("clases distintas o en otro orden", () => {
    rechaza(modelo({ clases: ["fuerte", "atacar", "defender"] }), "esquema", "clases");
    rechaza(modelo({ clases: ["atacar", "fuerte"] }), "esquema", "clases");
    rechaza(modelo({ clases: 3 as never }), "formato", "«clases»");
  });

  it("lista de árboles vacía o que no es una lista", () => {
    rechaza(modelo({ arboles: [] }), "formato", "«arboles»");
    rechaza(modelo({ arboles: {} as never }), "formato", "«arboles»");
  });

  it("número de árboles que no encaja con el algoritmo", () => {
    rechaza(modelo({ arboles: [TOCON, TOCON] }), "formato", "un solo árbol");
    rechaza(
      modelo({
        algoritmo: "boosting",
        boosting: { tasa_aprendizaje: 0.1, inicial: [0, 0, 0] },
        arboles: [hoja(1), hoja(1)],
      }),
      "formato",
      "3 árboles por ronda",
    );
  });

  it("boosting sin sus datos, o datos de boosting en otro algoritmo", () => {
    const arboles = [hoja(1), hoja(1), hoja(1)];
    rechaza(modelo({ algoritmo: "boosting", arboles, boosting: null }), "formato", "«boosting»");
    rechaza(
      modelo({ algoritmo: "boosting", arboles, boosting: { tasa_aprendizaje: 0.1, inicial: [0, 0] } }),
      "formato",
      "«boosting»",
    );
    rechaza(
      modelo({
        algoritmo: "boosting",
        arboles,
        boosting: { tasa_aprendizaje: Number.NaN, inicial: [0, 0, 0] },
      }),
      "formato",
      "«boosting»",
    );
    rechaza(modelo({ boosting: { tasa_aprendizaje: 0.1, inicial: [0, 0, 0] } }), "formato", "«boosting»");
  });

  describe("forma de los árboles", () => {
    const con = (cambios: Partial<ArbolJson>) => modelo({ arboles: [{ ...TOCON, ...cambios }] });

    it("árbol que no es un objeto o al que le faltan listas", () => {
      rechaza(modelo({ arboles: [7 as never] }), "formato", "árbol 1");
      rechaza(con({ umbral: undefined as never }), "formato", "árbol 1");
      rechaza(con({ valor: "x" as never }), "formato", "árbol 1");
    });

    it("dice qué árbol es el que falla", () => {
      rechaza(
        modelo({ algoritmo: "bosque", arboles: [TOCON, TOCON, { ...TOCON, izq: [1, -1] }] }),
        "formato",
        "árbol 3",
      );
    });

    it("listas de distinta longitud o vacías", () => {
      rechaza(con({ izq: [1, -1] }), "formato", "misma longitud");
      rechaza(modelo({ arboles: [{ feature: [], umbral: [], izq: [], der: [], valor: [] }] }), "formato", "árbol 1");
    });

    it("columna que no existe", () => {
      rechaza(con({ feature: [46, -1, -1] }), "formato", "columna");
      rechaza(con({ feature: [-2, -1, -1] }), "formato", "columna");
      rechaza(con({ feature: [1.5, -1, -1] }), "formato", "columna");
    });

    it("umbral que no es un número", () => {
      rechaza(con({ umbral: [Number.NaN, 0, 0] }), "formato", "umbral");
      rechaza(con({ umbral: ["0.5" as never, 0, 0] }), "formato", "umbral");
    });

    it("hijos fuera de rango", () => {
      rechaza(con({ izq: [3, -1, -1] }), "formato", "hijos");
      rechaza(con({ der: [-1, -1, -1] }), "formato", "hijos");
    });

    it("ciclos: un nodo no puede apuntar a sí mismo ni hacia atrás", () => {
      rechaza(con({ izq: [0, -1, -1] }), "formato", "hijos");
      rechaza(
        modelo({
          arboles: [
            {
              feature: [0, 0, -1],
              umbral: [0, 0, 0],
              izq: [1, 0, -1],
              der: [2, 2, -1],
              valor: TOCON.valor,
            },
          ],
        }),
        "formato",
        "hijos",
      );
    });

    it("una hoja no puede tener hijos", () => {
      rechaza(con({ izq: [1, 2, -1] }), "formato", "hijos");
    });

    it("probabilidades de las hojas mal formadas", () => {
      rechaza(con({ valor: [[0.4, 0.3, 0.3], [0.7, 0.3], [0.1, 0.1, 0.8]] }), "formato", "probabilidades");
      rechaza(con({ valor: [[0.4, 0.3, 0.3], [0.7, 0.2, 0.2], [0.1, 0.1, 0.8]] }), "formato", "suman");
      rechaza(con({ valor: [[0.4, 0.3, 0.3], [1.2, -0.2, 0], [0.1, 0.1, 0.8]] }), "formato", "probabilidades");
      rechaza(con({ valor: [[0.4, 0.3, 0.3], [Number.NaN, 0.5, 0.5], [0.1, 0.1, 0.8]] }), "formato", "probabilidades");
    });

    it("en boosting cada nodo lleva un solo número", () => {
      rechaza(
        modelo({
          algoritmo: "boosting",
          boosting: { tasa_aprendizaje: 0.1, inicial: [0, 0, 0] },
          arboles: [hoja(1), hoja(1), TOCON],
        }),
        "formato",
        "árbol 3",
      );
    });
  });

  describe("límites (docs/contratos.md §3)", () => {
    it("árbol demasiado profundo", () => {
      rechaza(modelo({ arboles: [cadena(9)] }), "limites", "profundidad");
      rechaza(modelo({ algoritmo: "bosque", arboles: [TOCON, cadena(9)] }), "limites", "profundidad");
    });

    it("bosque con más de 50 árboles", () => {
      rechaza(
        modelo({ algoritmo: "bosque", arboles: Array.from({ length: 51 }, () => TOCON) }),
        "limites",
        "50",
      );
    });

    it("boosting con más de 100 rondas o árboles de más de 3 niveles", () => {
      const boosting = { tasa_aprendizaje: 0.1, inicial: [0, 0, 0] };
      rechaza(
        modelo({ algoritmo: "boosting", boosting, arboles: Array.from({ length: 303 }, () => hoja(1)) }),
        "limites",
        "100",
      );
      rechaza(
        modelo({ algoritmo: "boosting", boosting, arboles: [hoja(1), hoja(1), cadena(4, [0.1])] }),
        "limites",
        "profundidad",
      );
    });

    it("la profundidad solo cuenta los nodos a los que se llega desde la raíz", () => {
      // Un tocón con nodos sueltos detrás: no cuentan.
      const conSobras: ArbolJson = {
        feature: [9, -1, -1, 0, -1, -1],
        umbral: [0.5, 0, 0, 0, 0, 0],
        izq: [1, -1, -1, 4, -1, -1],
        der: [2, -1, -1, 5, -1, -1],
        valor: [...TOCON.valor, ...TOCON.valor],
      };
      expect(validarModelo(modelo({ arboles: [conSobras] })).ok).toBe(true);
    });
  });

  it("no lanza excepciones con entradas raras", () => {
    const raros: unknown[] = [
      { ...modelo(), arboles: [null] },
      { ...modelo(), arboles: [[1, 2, 3]] },
      { ...modelo(), columnas: [1, 2, 3] },
      { ...modelo(), boosting: "si" },
      { ...modelo(), metricas: "muchas" },
      Object.create(null),
    ];
    for (const json of raros) {
      expect(() => validarModelo(json)).not.toThrow();
      expect(validarModelo(json).ok).toBe(false);
    }
  });
});
