/**
 * Ayudas para los tests de componentes: un servidor de mentira que responde por ruta.
 */
import { vi } from "vitest";
import { NOMBRE_FASE, permite, type Fase } from "@/servidor/fases";
import type {
  CombateDelTorneo,
  DatosDeEquipo,
  DatosDelTorneo,
  DatosDelTorneoDeEquipo,
  FilaDeClasificacion,
  GladiadorDelTorneo,
  RondaDelTorneo,
} from "./tipos";

type Contestacion = [estado: number, cuerpo: unknown];
/** Una respuesta fija, o una función que la calcula con el cuerpo recibido (y que puede tardar). */
type Ruta = Contestacion | ((cuerpo: unknown) => Contestacion | Promise<Contestacion>);

export interface Llamada {
  metodo: string;
  ruta: string;
  cuerpo: unknown;
}

/**
 * Sustituye `fetch` por un servidor que responde según «MÉTODO ruta». Cada ruta puede dar
 * una respuesta fija o una función que la calcula (y que puede hacerse esperar). Devuelve las
 * llamadas que se van haciendo, y `responder` para cambiar una respuesta a mitad del test.
 */
export function servidorFalso(rutas: Record<string, Ruta>) {
  const llamadas: Llamada[] = [];
  const fetchFalso = vi.fn(async (ruta: string, opciones: RequestInit = {}) => {
    const metodo = opciones.method ?? "GET";
    const cuerpo = typeof opciones.body === "string" ? JSON.parse(opciones.body) : undefined;
    llamadas.push({ metodo, ruta, cuerpo });
    const contestacion = rutas[`${metodo} ${ruta}`];
    if (!contestacion) {
      return Response.json({ mensaje: `❌ Ruta sin preparar en el test: ${metodo} ${ruta}` }, { status: 500 });
    }
    const [estado, respuesta] = typeof contestacion === "function" ? await contestacion(cuerpo) : contestacion;
    return Response.json(respuesta, { status: estado });
  });
  vi.stubGlobal("fetch", fetchFalso);

  return {
    llamadas,
    /** Las llamadas que cambian algo (todas menos los GET). */
    cambios: () => llamadas.filter((llamada) => llamada.metodo !== "GET"),
    responder(clave: string, contestacion: Ruta) {
      rutas[clave] = contestacion;
    },
  };
}

/** Lo que responde `GET /api/equipo` para un equipo de prueba en esa fase. */
export function datosDeEquipo(
  fase: Fase,
  cambios: Partial<DatosDeEquipo> = {},
): DatosDeEquipo & { mensaje: string } {
  return {
    equipo: { id: "e1", nombre: "Lobos" },
    fase,
    permisos: {
      enviar_modelo: permite(fase, "enviar_modelo"),
      forja: permite(fase, "forja"),
      sparring: permite(fase, "sparring"),
      bonus: permite(fase, "bonus"),
    },
    forja: null,
    modeloActivoId: null,
    medallas: { facil: false, medio: false, dificil: false, leon: false },
    mensaje: "✅ Equipo Lobos.",
    ...cambios,
  };
}

// Torneo ---------------------------------------------------------------------------------------

/** Un gladiador del torneo para los tests: equipo `e1` → gladiador «Lobo» del equipo «Lobos». */
export function gladiadorDePrueba(
  equipoId: string,
  nombre: string,
  cambios: Partial<GladiadorDelTorneo> = {},
): GladiadorDelTorneo {
  return {
    equipoId,
    equipo: `${nombre}s`,
    nombre,
    color1: "#112233",
    color2: "#445566",
    grito: "",
    arma: "espada",
    armadura: "media",
    puntos: { fuerza: 2, velocidad: 2, defensa: 1 },
    stats: { fuerza: 12, velocidad: 12, defensa: 9 },
    modelo: { numero: 1, nombre: "arbolito" },
    forjaPorDefecto: false,
    modeloPorDefecto: false,
    ...cambios,
  };
}

export const GLADIADORES: GladiadorDelTorneo[] = [
  gladiadorDePrueba("e1", "Lobo"),
  gladiadorDePrueba("e2", "Hiena"),
  gladiadorDePrueba("e3", "Oso"),
  gladiadorDePrueba("e4", "Lince"),
];

export function combateDePrueba(id: string, a: string, b: string | null, cambios: Partial<CombateDelTorneo> = {}): CombateDelTorneo {
  return { id, orden: 1, a, b, resultado: "a", vidaA: 120, vidaB: 0, vidaInicial: 200, turnos: 14, semilla: 1, ...cambios };
}

const fila = (equipoId: string, victorias: number, empates: number, derrotas: number): FilaDeClasificacion => ({
  equipoId,
  puntos: victorias * 3 + empates,
  victorias,
  empates,
  derrotas,
  combates: victorias + empates + derrotas,
});

/** Una ronda 1 de cuatro gladiadores con una subronda jugada de tres: pasan dos. */
export function rondaDePrueba(cambios: Partial<RondaDelTorneo> = {}): RondaDelTorneo {
  return {
    ronda: 1,
    participantes: ["e1", "e2", "e3", "e4"],
    totalSubrondas: 3,
    subrondasJugadas: 1,
    completa: false,
    plazas: 2,
    clasificacion: [fila("e3", 1, 0, 0), fila("e1", 1, 0, 0), fila("e2", 0, 0, 1), fila("e4", 0, 0, 1)],
    desempatesPendientes: [],
    tandasDeDesempate: 0,
    ultimo: {
      esDesempate: false,
      subronda: 1,
      combates: [combateDePrueba("c1", "e1", "e2"), combateDePrueba("c2", "e4", "e3", { resultado: "b", vidaA: 0, vidaB: 60, orden: 2 })],
    },
    ...cambios,
  };
}

/** Lo que responden las rutas del torneo en esa fase, con cuatro gladiadores. */
export function torneoDePrueba(fase: Fase, cambios: Partial<DatosDelTorneo> = {}): DatosDelTorneo {
  return {
    fase,
    nombreFase: NOMBRE_FASE[fase],
    plan: [
      { ronda: 1, participantes: 4, subrondas: 3, puntosLibres: 5, conLeon: false },
      { ronda: 3, participantes: 2, subrondas: 3, puntosLibres: 8, conLeon: false },
    ],
    gladiadores: GLADIADORES,
    ronda: null,
    puntosExtra: null,
    ranking: null,
    mensaje: `Estado del torneo en ${NOMBRE_FASE[fase]}.`,
    ...cambios,
  };
}

/** Lo mismo, visto por el equipo `e1`. */
export function torneoDeEquipoDePrueba(
  fase: Fase,
  cambios: Partial<DatosDelTorneoDeEquipo> = {},
): DatosDelTorneoDeEquipo {
  return {
    ...torneoDePrueba(fase),
    equipoId: "e1",
    misPuntosExtra: { clasificado: false, puedeRepartir: false, puntos: null },
    ...cambios,
  };
}
