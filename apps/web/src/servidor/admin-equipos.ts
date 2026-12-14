/**
 * Panel de admin: equipos y modelos (docs/web.md §6).
 */
import { NOMBRE_ALGORITMO, type Algoritmo, type ModeloJson } from "@coliseo/motor";
import { sinSesionDeAdmin } from "./acceso";
import { cambiarCodigo, codigoDelEquipo, crearEquipo, NombreRepetido } from "./equipos";
import { faseActual } from "./estado";
import { rondaDeFase } from "./fases";
import { cuerpoDe, esUuid, respuesta } from "./respuestas";
import { db } from "./supabase";
import { notaEnTestOculto, recargarTestOculto } from "./test-oculto";

const MAX_LETRAS_NOMBRE = 40;

const noExiste = () => respuesta(404, { mensaje: "❌ Ese equipo no existe." });

/** `GET /api/admin/equipos`: los equipos, su código y lo que lleva hecho cada uno. */
export async function listarEquipos(peticion: Request): Promise<Response> {
  const sinAdmin = sinSesionDeAdmin(peticion);
  if (sinAdmin) return sinAdmin;

  const [equipos, modelos, forjas, sparring] = await Promise.all([
    db()
      .from("equipos")
      .select("id, nombre, codigo_cifrado, creado_en, modelo_activo_id")
      .order("creado_en")
      .order("id")
      .overrideTypes<
        {
          id: string;
          nombre: string;
          codigo_cifrado: string | null;
          creado_en: string;
          modelo_activo_id: string | null;
        }[]
      >(),
    db()
      .from("modelos")
      .select("id, equipo_id, numero, nombre")
      .overrideTypes<{ id: string; equipo_id: string; numero: number; nombre: string }[]>(),
    db()
      .from("forjas")
      .select("equipo_id, nombre_gladiador, arma, armadura")
      .overrideTypes<{ equipo_id: string; nombre_gladiador: string; arma: string; armadura: string }[]>(),
    db().from("sparring").select("equipo_id").overrideTypes<{ equipo_id: string }[]>(),
  ]);
  for (const { error } of [equipos, modelos, forjas, sparring]) {
    if (error) throw new Error(error.message);
  }

  const lista = (equipos.data ?? []).map((equipo) => {
    const suyos = (modelos.data ?? []).filter((modelo) => modelo.equipo_id === equipo.id);
    const activo = suyos.find((modelo) => modelo.id === equipo.modelo_activo_id);
    const forja = (forjas.data ?? []).find((fila) => fila.equipo_id === equipo.id);
    return {
      id: equipo.id,
      nombre: equipo.nombre,
      codigo: codigoDelEquipo(equipo.codigo_cifrado),
      creadoEn: equipo.creado_en,
      modelos: suyos.length,
      modeloActivo: activo ? { numero: activo.numero, nombre: activo.nombre } : null,
      forja: forja ? { nombre: forja.nombre_gladiador, arma: forja.arma, armadura: forja.armadura } : null,
      combatesDeSparring: (sparring.data ?? []).filter((fila) => fila.equipo_id === equipo.id).length,
    };
  });
  return respuesta(200, {
    equipos: lista,
    mensaje: lista.length === 1 ? "👥 Hay 1 equipo." : `👥 Hay ${lista.length} equipos.`,
  });
}

/** `POST /api/admin/equipos`: crea un equipo y devuelve su código. */
export async function crearEquipoNuevo(peticion: Request): Promise<Response> {
  const sinAdmin = sinSesionDeAdmin(peticion);
  if (sinAdmin) return sinAdmin;

  const { nombre } = await cuerpoDe(peticion);
  const limpio = typeof nombre === "string" ? nombre.replace(/\s+/g, " ").trim() : "";
  if (!limpio || limpio.length > MAX_LETRAS_NOMBRE) {
    return respuesta(400, {
      mensaje: `❌ Escribe el nombre del equipo (máximo ${MAX_LETRAS_NOMBRE} caracteres).`,
    });
  }

  // Cerrado el mercado, los gladiadores ya están congelados: un equipo nuevo no tendría el suyo.
  const fase = await faseActual();
  if (fase !== "preparacion" && fase !== "entrenamiento") {
    return respuesta(409, { mensaje: "❌ Con el mercado cerrado ya no se pueden crear equipos." });
  }

  try {
    const equipo = await crearEquipo(limpio);
    return respuesta(201, {
      equipo,
      mensaje: `✅ Equipo «${equipo.nombre}» creado. Su código es ${equipo.codigo}.`,
    });
  } catch (error) {
    if (error instanceof NombreRepetido) {
      return respuesta(409, { mensaje: `❌ ${error.message}` });
    }
    throw error;
  }
}

/** `DELETE /api/admin/equipos/:id`: borra un equipo con sus modelos, su forja y su sparring. */
export async function borrarEquipo(peticion: Request, equipoId: string): Promise<Response> {
  const sinAdmin = sinSesionDeAdmin(peticion);
  if (sinAdmin) return sinAdmin;

  // Con el torneo en marcha, borrar un equipo se llevaría por delante sus combates.
  const fase = await faseActual();
  if (rondaDeFase(fase) !== null || fase === "bonus_1" || fase === "bonus_2" || fase === "premios") {
    return respuesta(409, {
      mensaje: "❌ Con el torneo empezado no se pueden borrar equipos. Si hace falta, reinicia.",
    });
  }
  if (!esUuid(equipoId)) {
    return noExiste();
  }

  const { data, error } = await db()
    .from("equipos")
    .delete()
    .eq("id", equipoId)
    .select("nombre")
    .maybeSingle<{ nombre: string }>();
  if (error) throw new Error(error.message);
  if (!data) {
    return noExiste();
  }
  return respuesta(200, { mensaje: `🗑️ Equipo «${data.nombre}» borrado.` });
}

/** `POST /api/admin/equipos/:id/codigo`: da un código nuevo a un equipo; el anterior deja de valer. */
export async function darCodigoNuevo(peticion: Request, equipoId: string): Promise<Response> {
  const sinAdmin = sinSesionDeAdmin(peticion);
  if (sinAdmin) return sinAdmin;

  const equipo = esUuid(equipoId) ? await cambiarCodigo(equipoId) : null;
  if (!equipo) {
    return noExiste();
  }
  return respuesta(200, {
    equipo,
    mensaje: `✅ Código nuevo de «${equipo.nombre}»: ${equipo.codigo}. El anterior ya no vale.`,
  });
}

/**
 * `GET /api/admin/modelos`: todos los modelos con su nota en el test oculto, de mejor a
 * peor. Los que no tienen nota, al final. Es una comprobación nuestra, no da ningún premio.
 */
export async function listarModelos(peticion: Request): Promise<Response> {
  const sinAdmin = sinSesionDeAdmin(peticion);
  if (sinAdmin) return sinAdmin;

  const [modelos, equipos] = await Promise.all([
    db()
      .from("modelos")
      .select("id, equipo_id, numero, nombre, algoritmo, acierto_notebook, nota_test_oculto, creado_en")
      .order("nota_test_oculto", { ascending: false, nullsFirst: false })
      .order("creado_en")
      .overrideTypes<
        {
          id: string;
          equipo_id: string;
          numero: number;
          nombre: string;
          algoritmo: Algoritmo;
          acierto_notebook: number | null;
          nota_test_oculto: number | null;
          creado_en: string;
        }[]
      >(),
    db()
      .from("equipos")
      .select("id, nombre, modelo_activo_id")
      .overrideTypes<{ id: string; nombre: string; modelo_activo_id: string | null }[]>(),
  ]);
  if (modelos.error) throw new Error(modelos.error.message);
  if (equipos.error) throw new Error(equipos.error.message);

  const porId = new Map(equipos.data.map((equipo) => [equipo.id, equipo]));
  const lista = modelos.data.map((modelo) => ({
    id: modelo.id,
    equipoId: modelo.equipo_id,
    equipo: porId.get(modelo.equipo_id)?.nombre ?? "",
    numero: modelo.numero,
    nombre: modelo.nombre,
    algoritmo: modelo.algoritmo,
    nombreAlgoritmo: NOMBRE_ALGORITMO[modelo.algoritmo],
    aciertoNotebook: modelo.acierto_notebook,
    notaTestOculto: modelo.nota_test_oculto,
    creadoEn: modelo.creado_en,
    activo: porId.get(modelo.equipo_id)?.modelo_activo_id === modelo.id,
  }));
  return respuesta(200, {
    modelos: lista,
    mensaje: lista.length === 1 ? "📚 Hay 1 modelo." : `📚 Hay ${lista.length} modelos.`,
  });
}

/**
 * `POST /api/admin/modelos/notas`: vuelve a descargar el test oculto y pone nota a todos
 * los modelos. Hace falta después de subir el test oculto (los modelos que llegaron antes
 * no tienen nota) o de cambiarlo por otro (el servidor seguía usando el anterior).
 */
export async function recalcularNotas(peticion: Request): Promise<Response> {
  const sinAdmin = sinSesionDeAdmin(peticion);
  if (sinAdmin) return sinAdmin;

  const filas = await recargarTestOculto();
  if (filas === null) {
    return respuesta(409, {
      mensaje: "❌ Todavía no hay test oculto en el almacén. Súbelo y vuelve a pulsar el botón.",
    });
  }

  const ids = await db().from("modelos").select("id").order("creado_en").overrideTypes<{ id: string }[]>();
  if (ids.error) throw new Error(ids.error.message);

  // De uno en uno: cada JSON puede pesar hasta 2 MB y no hace falta tenerlos todos en memoria.
  let modelos = 0;
  for (const { id } of ids.data) {
    const modelo = await db().from("modelos").select("json").eq("id", id).maybeSingle<{ json: ModeloJson }>();
    if (modelo.error) throw new Error(modelo.error.message);
    if (!modelo.data) continue; // Lo han borrado mientras tanto.
    const { error } = await db()
      .from("modelos")
      .update({ nota_test_oculto: await notaEnTestOculto(modelo.data.json) })
      .eq("id", id);
    if (error) throw new Error(error.message);
    modelos++;
  }

  const cuantasFilas = `${filas} ${filas === 1 ? "fila" : "filas"}`;
  return respuesta(200, {
    modelos,
    filas,
    mensaje:
      modelos === 0
        ? `✅ El test oculto está en su sitio (${cuantasFilas}). Todavía no hay modelos.`
        : `✅ Notas recalculadas: ${modelos} ${modelos === 1 ? "modelo" : "modelos"}, con un test oculto de ${cuantasFilas}.`,
  });
}
