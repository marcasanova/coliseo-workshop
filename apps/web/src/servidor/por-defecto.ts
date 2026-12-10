/**
 * Lo que se le asigna, al cerrar el mercado, al equipo que no ha terminado su gladiador:
 * así todos los equipos juegan el torneo aunque no hayan enviado un modelo o no hayan forjado.
 */
import { COLUMNAS, type Equipamiento, type ModeloJson } from "@coliseo/motor";

export const NOMBRE_MODELO_POR_DEFECTO = "Modelo de reserva";

/**
 * Modelo para el equipo que no ha enviado ninguno: un árbol de una sola hoja que siempre
 * ataca. Es flojo a propósito: no debe ganar a un equipo que sí ha entrenado el suyo.
 */
export function modeloPorDefecto(): ModeloJson {
  return {
    formato: "coliseo-modelo/1",
    nombre: NOMBRE_MODELO_POR_DEFECTO,
    algoritmo: "arbol",
    columnas: [...COLUMNAS],
    clases: ["atacar", "fuerte", "defender"],
    arboles: [{ feature: [-1], umbral: [0], izq: [-1], der: [-1], valor: [[1, 0, 0]] }],
    boosting: null,
  };
}

/**
 * Forja para el equipo que no ha forjado: un equipo equilibrado y sin colores propios.
 * El gladiador lleva el nombre del equipo.
 */
export const FORJA_POR_DEFECTO: Equipamiento & { color1: string; color2: string } = {
  color1: "#6b7280",
  color2: "#d1d5db",
  arma: "espada",
  armadura: "media",
  puntos: { fuerza: 2, velocidad: 2, defensa: 1 },
};
