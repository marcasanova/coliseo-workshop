import { COLUMNAS, type ModeloJson } from "@coliseo/motor";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { crearEquipo } from "@/servidor/equipos";
import type { Fase } from "@/servidor/fases";
import { guardarForja } from "@/servidor/forja";
import { recibirModelo } from "@/servidor/notebook";
import { firmarSesion, NOMBRE_COOKIE } from "@/servidor/sesion";
import { olvidarTestOculto } from "@/servidor/test-oculto";

const opciones = { auth: { persistSession: false, autoRefreshToken: false } };

/** Cliente como el del navegador: solo con la clave pública. */
export function clientePublico(): SupabaseClient {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "",
    opciones,
  );
}

/** Cliente como el del servidor: con la clave secreta. */
export function clienteSecreto(): SupabaseClient {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    process.env.SUPABASE_SECRET_KEY ?? "",
    opciones,
  );
}

/** Deja la base de datos como recién creada: sin equipos (ni nada que cuelgue de ellos) y en la fase inicial. */
export async function vaciarBaseDeDatos(): Promise<void> {
  const db = clienteSecreto();
  const borrado = await db.from("equipos").delete().not("id", "is", null);
  if (borrado.error) throw new Error(borrado.error.message);
  await ponerFase("preparacion");
  await quitarTestOculto();
}

export async function ponerFase(fase: Fase): Promise<void> {
  const { error } = await clienteSecreto()
    .from("torneo_estado")
    .update({ fase, ronda: null, subronda: null })
    .eq("id", true);
  if (error) throw new Error(error.message);
}

/** Crea un equipo y devuelve también su código, que solo se conoce al crearlo. */
export async function crearEquipoDePrueba(nombre: string) {
  return crearEquipo(nombre);
}

/** Sube un test oculto al almacén privado. */
export async function subirTestOculto(csv: string): Promise<void> {
  const { error } = await clienteSecreto()
    .storage.from("privado")
    .upload("test_oculto.csv", csv, { upsert: true, contentType: "text/csv" });
  if (error) throw new Error(error.message);
  olvidarTestOculto();
}

export async function quitarTestOculto(): Promise<void> {
  await clienteSecreto().storage.from("privado").remove(["test_oculto.csv"]);
  olvidarTestOculto();
}

/** Dirección IP distinta en cada petición, para que el límite de intentos no mezcle tests. */
let ultimaIp = 0;
export function ipNueva(): string {
  ultimaIp++;
  return `10.1.${Math.floor(ultimaIp / 250)}.${ultimaIp % 250}`;
}

/** Petición como las del notebook: con el código de equipo en la cabecera. */
export function peticionDeNotebook(
  ruta: string,
  opcionesDePeticion: { codigo?: string; cuerpo?: unknown; texto?: string; ip?: string } = {},
): Request {
  const { codigo, cuerpo, texto, ip = ipNueva() } = opcionesDePeticion;
  const cabeceras: Record<string, string> = { "x-forwarded-for": ip };
  if (codigo !== undefined) cabeceras["X-Codigo-Equipo"] = codigo;
  const body = texto ?? (cuerpo === undefined ? undefined : JSON.stringify(cuerpo));
  if (body !== undefined) cabeceras["Content-Type"] = "application/json";
  return new Request(`http://localhost:3100${ruta}`, {
    method: body === undefined ? "GET" : "POST",
    headers: cabeceras,
    body,
  });
}

/** Cabecera `Cookie` de un equipo que ya ha entrado en la web. */
export function cookieDeEquipo(equipoId: string): string {
  const valor = firmarSesion({ tipo: "equipo", equipoId }, process.env.SESSION_SECRET ?? "", Date.now());
  return `${NOMBRE_COOKIE}=${valor}`;
}

/** Contraseña de admin de los tests (su hash se configura en preparar.ts). */
export const CONTRASENA_ADMIN = "contraseña-de-prueba";

/** Cabecera `Cookie` del admin. */
export function cookieDeAdmin(): string {
  const valor = firmarSesion({ tipo: "admin" }, process.env.SESSION_SECRET ?? "", Date.now());
  return `${NOMBRE_COOKIE}=${valor}`;
}

/** Petición como las de las páginas de la web: con la cookie de sesión. */
export function peticionWeb(
  ruta: string,
  opcionesDePeticion: {
    metodo?: string;
    cuerpo?: unknown;
    texto?: string;
    cookie?: string;
    ip?: string;
  } = {},
): Request {
  const { metodo = "GET", cuerpo, texto, cookie, ip = ipNueva() } = opcionesDePeticion;
  const cabeceras: Record<string, string> = { "x-forwarded-for": ip };
  if (cookie) cabeceras.cookie = cookie;
  const body = texto ?? (cuerpo === undefined ? undefined : JSON.stringify(cuerpo));
  if (body !== undefined) cabeceras["Content-Type"] = "application/json";
  return new Request(`http://localhost:3100${ruta}`, { method: metodo, headers: cabeceras, body });
}

/** Envía un modelo como lo haría el notebook y devuelve lo que responde la API. */
export async function enviarModeloDePrueba(
  codigo: string,
  cambios: Partial<ModeloJson> = {},
): Promise<{ id: string; numero: number; nombre: string }> {
  const respuesta = await recibirModelo(
    peticionDeNotebook("/api/v1/modelos", { codigo, cuerpo: modeloDePrueba(cambios) }),
  );
  if (respuesta.status !== 201) {
    throw new Error(`No se ha podido enviar el modelo de prueba: ${await respuesta.text()}`);
  }
  return respuesta.json();
}

export const FORJA_DE_PRUEBA = {
  nombre: "Máximo",
  color1: "#b91c1c",
  color2: "#facc15",
  grito: "¡Por Roma!",
  arma: "hacha",
  armadura: "ligera",
  puntos: { fuerza: 2, velocidad: 3, defensa: 0 },
};

/** Guarda la forja de un equipo como lo haría su página (hace falta la fase de entrenamiento). */
export async function forjarDePrueba(
  equipoId: string,
  cambios: Partial<typeof FORJA_DE_PRUEBA> = {},
): Promise<void> {
  const respuesta = await guardarForja(
    peticionWeb("/api/equipo/forja", {
      metodo: "PUT",
      cuerpo: { ...FORJA_DE_PRUEBA, ...cambios },
      cookie: cookieDeEquipo(equipoId),
    }),
  );
  if (respuesta.status !== 200) {
    throw new Error(`No se ha podido forjar el gladiador de prueba: ${await respuesta.text()}`);
  }
}

const ARMAS_DE_PRUEBA = ["espada", "lanza", "hacha", "tridente"];
const ARMADURAS_DE_PRUEBA = ["ligera", "media", "pesada"];

/**
 * Crea equipos («Equipo 1», «Equipo 2»…) con un modelo enviado y el gladiador forjado
 * («Gladiador 1»…, cada uno con un arma y una armadura), y deja el taller en entrenamiento.
 */
export async function equiposListos(cuantos: number) {
  const equipos: Awaited<ReturnType<typeof crearEquipoDePrueba>>[] = [];
  for (let i = 0; i < cuantos; i++) {
    equipos.push(await crearEquipoDePrueba(`Equipo ${i + 1}`));
  }
  await ponerFase("entrenamiento");
  for (const [i, equipo] of equipos.entries()) {
    await enviarModeloDePrueba(equipo.codigo);
    await forjarDePrueba(equipo.id, {
      nombre: `Gladiador ${i + 1}`,
      arma: ARMAS_DE_PRUEBA[i % ARMAS_DE_PRUEBA.length],
      armadura: ARMADURAS_DE_PRUEBA[i % ARMADURAS_DE_PRUEBA.length],
    });
  }
  return equipos;
}

/**
 * Modelo de un árbol que lee la última acción del rival:
 * atacar → defender · fuerte → atacar · si no → fuerte.
 */
export function modeloDePrueba(cambios: Partial<ModeloJson> = {}): ModeloJson {
  return {
    formato: "coliseo-modelo/1",
    nombre: "contraataca",
    algoritmo: "arbol",
    columnas: [...COLUMNAS],
    clases: ["atacar", "fuerte", "defender"],
    arboles: [
      {
        feature: [COLUMNAS.indexOf("rival_ult_1_atacar"), COLUMNAS.indexOf("rival_ult_1_fuerte"), -1, -1, -1],
        umbral: [0.5, 0.5, 0, 0, 0],
        izq: [1, 3, -1, -1, -1],
        der: [2, 4, -1, -1, -1],
        valor: [
          [0.3, 0.4, 0.3],
          [0.5, 0.5, 0],
          [0, 0, 1],
          [0, 1, 0],
          [1, 0, 0],
        ],
      },
    ],
    boosting: null,
    metricas: { acierto_test: 0.52, filas_entrenamiento: 45000 },
    parametros: { max_depth: 2 },
    ...cambios,
  };
}

const FILA_BASE: Record<string, string> = {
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

/**
 * Test oculto de 4 filas en el que `modeloDePrueba()` acierta 3: nota 0,75.
 * Cada par es [última acción del rival, acción del rival en este turno].
 */
export function csvDeTestOculto(): string {
  const casos: [ultima: string, accion: string][] = [
    ["atacar", "atacar"], // dice Defender: acierto
    ["fuerte", "defender"], // dice Atacar y ganaba Fuerte: fallo
    ["defender", "defender"], // dice Fuerte: acierto
    ["ninguna", "defender"], // dice Fuerte: acierto
  ];
  const columnas = Object.keys(FILA_BASE);
  const lineas = casos.map(([ultima, accion]) => {
    const fila: Record<string, string> = { ...FILA_BASE, rival_ult_1: ultima, accion_rival: accion };
    return columnas.map((columna) => fila[columna]).join(",");
  });
  return [columnas.join(","), ...lineas].join("\n") + "\n";
}
