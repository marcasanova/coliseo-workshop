import { describe, expect, it } from "vitest";
import { revisarTestOculto } from "./revisar-test-oculto";

const FILA: Record<string, string> = {
  id_combate: "1",
  turno: "7",
  arena: "Roma",
  fecha: "0079-08-24",
  gladiador: "Flamma",
  mi_arma: "hacha",
  mi_armadura: "ligera",
  mi_fuerza: "17",
  mi_velocidad: "13",
  mi_defensa: "3",
  mi_vida_pct: "62.5",
  rival_arma: "tridente",
  rival_armadura: "pesada",
  rival_fuerza: "8",
  rival_velocidad: "4",
  rival_defensa: "18",
  rival_vida_pct: "40",
  rival_es_leon: "0",
  rival_ult_1: "defender",
  rival_ult_2: "defender",
  rival_ult_3: "atacar",
  mi_ult_1: "fuerte",
  mi_ult_2: "atacar",
  mi_accion: "atacar",
  accion_rival: "fuerte",
  resultado_combate: "victoria",
};

const COLUMNAS = Object.keys(FILA);

function csv(...filas: Partial<Record<string, string>>[]): string {
  const lineas = filas.map((cambios) => {
    const fila = { ...FILA, ...cambios };
    return COLUMNAS.map((columna) => fila[columna]).join(",");
  });
  return [COLUMNAS.join(","), ...lineas].join("\n") + "\n";
}

describe("revisarTestOculto", () => {
  it("cuenta las filas y los combates de un archivo limpio", () => {
    expect(revisarTestOculto(csv({}, { turno: "8" }, { id_combate: "2", turno: "1" }))).toEqual({
      filas: 3,
      combates: 2,
    });
  });

  it("no acepta un archivo vacío ni uno que solo tiene la cabecera", () => {
    expect(() => revisarTestOculto("")).toThrow("El archivo no tiene ninguna fila.");
    expect(() => revisarTestOculto(csv())).toThrow("El archivo no tiene ninguna fila.");
  });

  it("no acepta filas sin la acción del rival: sin ella no se puede poner nota", () => {
    expect(() => revisarTestOculto(csv({}, { accion_rival: "" }))).toThrow(
      "Línea 3: La fila no tiene un valor válido en «accion_rival». El test oculto tiene que estar limpio: ¿es el CSV público?",
    );
  });

  it("no acepta el CSV sucio de los alumnos: texto mal escrito o números vacíos", () => {
    expect(() => revisarTestOculto(csv({ mi_arma: "HACHA " }))).toThrow(
      "Línea 2: La fila no tiene un valor válido en «mi_arma». El test oculto tiene que estar limpio: ¿es el CSV público?",
    );
    expect(() => revisarTestOculto(csv({}, {}, { rival_vida_pct: "" }))).toThrow(
      "Línea 4: La fila no tiene un número válido en «rival_vida_pct». El test oculto tiene que estar limpio: ¿es el CSV público?",
    );
  });
});
