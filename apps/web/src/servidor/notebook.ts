/**
 * API para el notebook (docs/contratos.md §4). El equipo se identifica con su código
 * en la cabecera `X-Codigo-Equipo`. Los mensajes están pensados para enseñárselos tal
 * cual al alumno.
 */
import { MAX_BYTES_MODELO, NOMBRE_ALGORITMO, validarModelo } from "@coliseo/motor";
import { equipoPorCodigo, limiteDeCodigos, type Equipo } from "./equipos";
import { faseActual } from "./estado";
import { permite } from "./fases";
import { direccionDe, respuesta } from "./respuestas";
import { db } from "./supabase";
import { notaEnTestOculto } from "./test-oculto";

const CABECERA_CODIGO = "x-codigo-equipo";
const MAX_LETRAS_NOMBRE = 60;

/**
 * Identifica al equipo de la petición. Si no puede, devuelve la respuesta de error:
 * 429 si desde esa dirección ha habido demasiados códigos incorrectos, 401 si el código no existe.
 */
async function identificar(peticion: Request, mensaje401: string): Promise<Equipo | Response> {
  const direccion = direccionDe(peticion);
  const ahora = Date.now();
  if (limiteDeCodigos.bloqueado(direccion, ahora)) {
    return respuesta(429, {
      mensaje: "⏳ Demasiados intentos con códigos incorrectos. Espera unos minutos y vuelve a probar.",
    });
  }
  const equipo = await equipoPorCodigo(peticion.headers.get(CABECERA_CODIGO));
  if (!equipo) {
    limiteDeCodigos.apuntarFallo(direccion, ahora);
    return respuesta(401, { mensaje: mensaje401 });
  }
  return equipo;
}

/** `GET /api/v1/equipo`: comprueba el código de equipo al empezar el notebook. */
export async function saludarEquipo(peticion: Request): Promise<Response> {
  const equipo = await identificar(peticion, "❌ Ese código de equipo no existe. Revísalo en la web.");
  if (equipo instanceof Response) {
    return equipo;
  }
  return respuesta(200, {
    equipo: equipo.nombre,
    mensaje: `✅ Hola, equipo ${equipo.nombre}. ¡A por ello!`,
  });
}

/** Hora de Madrid en formato `10:42`, para el nombre por defecto de un modelo. */
function horaDelTaller(): string {
  return new Intl.DateTimeFormat("es-ES", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Europe/Madrid",
  }).format(new Date());
}

/** `POST /api/v1/modelos`: recibe un modelo y lo guarda en la biblioteca del equipo. */
export async function recibirModelo(peticion: Request): Promise<Response> {
  const equipo = await identificar(peticion, "❌ Ese código de equipo no existe.");
  if (equipo instanceof Response) {
    return equipo;
  }

  const fase = await faseActual();
  if (!permite(fase, "enviar_modelo")) {
    return respuesta(403, {
      mensaje:
        fase === "preparacion"
          ? "⛔ Todavía no se pueden enviar modelos: espera a que empiece el entrenamiento."
          : "⛔ El mercado está cerrado: ya no se pueden enviar modelos.",
    });
  }

  const demasiadoGrande = () =>
    respuesta(413, {
      mensaje: "❌ El modelo es demasiado grande. Baja la profundidad o el número de árboles.",
    });
  if (Number(peticion.headers.get("content-length") ?? 0) > MAX_BYTES_MODELO) {
    return demasiadoGrande();
  }
  const texto = await peticion.text();
  const tamano = Buffer.byteLength(texto);
  if (tamano > MAX_BYTES_MODELO) {
    return demasiadoGrande();
  }

  let json: unknown;
  try {
    json = JSON.parse(texto);
  } catch {
    return respuesta(400, {
      mensaje: "❌ El modelo no tiene el formato esperado: no es un JSON válido.",
    });
  }

  const validacion = validarModelo(json);
  if (!validacion.ok) {
    return respuesta(validacion.error === "formato" ? 400 : 422, { mensaje: validacion.mensaje });
  }
  const { modelo } = validacion;

  const algoritmo = NOMBRE_ALGORITMO[modelo.algoritmo];
  const acierto = modelo.metricas?.acierto_test;
  const aciertoNotebook =
    typeof acierto === "number" && acierto >= 0 && acierto <= 1 ? acierto : null;

  const { data, error } = await db()
    .rpc("insertar_modelo", {
      p_equipo_id: equipo.id,
      p_nombre: (modelo.nombre ?? "").trim().slice(0, MAX_LETRAS_NOMBRE),
      p_nombre_por_defecto: `#{numero} · ${algoritmo} · ${horaDelTaller()}`,
      p_algoritmo: modelo.algoritmo,
      p_json: modelo,
      p_tamano_bytes: tamano,
      p_acierto_notebook: aciertoNotebook,
      p_nota_test_oculto: await notaEnTestOculto(modelo),
    })
    .single<{ id: string; numero: number; nombre: string }>();
  if (error) throw new Error(error.message);

  const detalle =
    aciertoNotebook === null ? algoritmo : `${algoritmo}, acierto ${Math.round(aciertoNotebook * 100)} %`;
  return respuesta(201, {
    id: data.id,
    numero: data.numero,
    nombre: data.nombre,
    mensaje: `✅ Modelo #${data.numero} «${data.nombre}» recibido (${detalle}). Ve a la web para probarlo.`,
  });
}
