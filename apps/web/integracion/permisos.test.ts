import { beforeAll, describe, expect, it } from "vitest";
import { clientePublico, clienteSecreto, vaciarBaseDeDatos } from "./ayudas";

/** Código de Postgres para «permiso denegado». */
const PERMISO_DENEGADO = "42501";

/** Tablas que solo toca el servidor, con una columna que nunca está vacía. */
const TABLAS_PRIVADAS = [
  ["equipos", "id"],
  ["modelos", "id"],
  ["forjas", "equipo_id"],
  ["sparring", "id"],
  ["gladiadores_congelados", "equipo_id"],
  ["torneo_participantes", "equipo_id"],
  ["torneo_bonus", "equipo_id"],
  ["torneo_combates", "id"],
] as const;

describe("permisos de la base de datos (docs/web.md §4)", () => {
  const publico = clientePublico();
  const secreto = clienteSecreto();

  beforeAll(async () => {
    await vaciarBaseDeDatos();
    const { error } = await secreto
      .from("equipos")
      .insert({ nombre: "Lobos", codigo_hash: "hash-de-prueba" });
    expect(error).toBeNull();
  });

  describe.each(TABLAS_PRIVADAS)("tabla %s", (tabla, columna) => {
    it("la clave pública no puede leerla", async () => {
      const { data, error } = await publico.from(tabla).select("*");
      expect(error?.code).toBe(PERMISO_DENEGADO);
      expect(data).toBeNull();
    });

    it("la clave pública no puede escribir en ella", async () => {
      const { error } = await publico.from(tabla).delete().not(columna, "is", null);
      expect(error?.code).toBe(PERMISO_DENEGADO);
    });

    it("la clave secreta sí puede leerla", async () => {
      const { error } = await secreto.from(tabla).select("*");
      expect(error).toBeNull();
    });
  });

  it("la clave secreta ve el equipo creado", async () => {
    const { data, error } = await secreto.from("equipos").select("nombre");
    expect(error).toBeNull();
    expect(data).toEqual([{ nombre: "Lobos" }]);
  });

  describe("torneo_estado: lo único que ve el proyector", () => {
    it("tiene una sola fila y empieza en la fase de preparación", async () => {
      const { data, error } = await secreto.from("torneo_estado").select("fase, ronda, subronda");
      expect(error).toBeNull();
      expect(data).toEqual([{ fase: "preparacion", ronda: null, subronda: null }]);
    });

    it("la clave pública puede leerla", async () => {
      const { data, error } = await publico.from("torneo_estado").select("fase");
      expect(error).toBeNull();
      expect(data).toEqual([{ fase: "preparacion" }]);
    });

    it("la clave pública no puede cambiarla", async () => {
      const { error } = await publico.from("torneo_estado").update({ fase: "premios" }).eq("id", true);
      expect(error?.code).toBe(PERMISO_DENEGADO);
      const { data } = await secreto.from("torneo_estado").select("fase");
      expect(data).toEqual([{ fase: "preparacion" }]);
    });

    it("no admite una segunda fila ni una fase inventada", async () => {
      const otra = await secreto.from("torneo_estado").insert({ id: false, fase: "preparacion" });
      expect(otra.error).not.toBeNull();
      const rara = await secreto.from("torneo_estado").update({ fase: "merienda" }).eq("id", true);
      expect(rara.error).not.toBeNull();
    });
  });

  describe("funciones del servidor", () => {
    it("la clave pública no puede cerrar el mercado, cambiar de fase ni reiniciar", async () => {
      const llamadas = [
        publico.rpc("reiniciar_taller", { p_conservar_equipos: false }),
        publico.rpc("reiniciar_torneo"),
        publico.rpc("cambiar_fase", {
          p_de: "preparacion",
          p_a: "premios",
          p_ronda: null,
          p_ronda_participantes: null,
          p_participantes: null,
        }),
        publico.rpc("cerrar_mercado", {
          p_modelo_por_defecto: {},
          p_nombre_modelo_por_defecto: "x",
          p_forja_por_defecto: {},
        }),
      ];
      for (const llamada of llamadas) {
        const { error } = await llamada;
        expect(error?.code).toBe(PERMISO_DENEGADO);
      }
      const { data } = await secreto.from("equipos").select("nombre");
      expect(data).toEqual([{ nombre: "Lobos" }]);
      const estado = await secreto.from("torneo_estado").select("fase");
      expect(estado.data).toEqual([{ fase: "preparacion" }]);
    });

    it("cambiar_fase solo cambia si el taller sigue en la fase de la que se parte", async () => {
      const { data: lobos } = await secreto.from("equipos").select("id").single();
      const cambiar = (de: string, a: string, participantes: string[] | null = null) =>
        secreto.rpc("cambiar_fase", {
          p_de: de,
          p_a: a,
          p_ronda: a === "final" ? 3 : null,
          p_ronda_participantes: participantes ? 3 : null,
          p_participantes: participantes,
        });

      // No está en «entrenamiento»: no cambia nada ni apunta participantes.
      const fallido = await cambiar("entrenamiento", "final", [lobos?.id]);
      expect(fallido.error).toBeNull();
      expect(fallido.data).toBe(false);
      expect((await secreto.from("torneo_participantes").select("*")).data).toEqual([]);
      expect((await secreto.from("torneo_estado").select("fase")).data).toEqual([{ fase: "preparacion" }]);

      // Desde la fase correcta cambia y apunta quién juega la ronda, en orden.
      const hecho = await cambiar("preparacion", "final", [lobos?.id]);
      expect(hecho.error).toBeNull();
      expect(hecho.data).toBe(true);
      expect((await secreto.from("torneo_estado").select("fase, ronda, subronda")).data).toEqual([
        { fase: "final", ronda: 3, subronda: null },
      ]);
      expect((await secreto.from("torneo_participantes").select("ronda, equipo_id, orden")).data).toEqual([
        { ronda: 3, equipo_id: lobos?.id, orden: 1 },
      ]);

      await vaciarBaseDeDatos();
    });
  });

  describe("almacén privado (test oculto)", () => {
    it("existe y no es público", async () => {
      const { data, error } = await secreto.storage.getBucket("privado");
      expect(error).toBeNull();
      expect(data?.public).toBe(false);
    });

    it("la clave pública no puede descargar ni listar nada", async () => {
      const subida = await secreto.storage
        .from("privado")
        .upload("prueba-permisos.txt", "secreto", { upsert: true, contentType: "text/plain" });
      expect(subida.error).toBeNull();

      const descarga = await publico.storage.from("privado").download("prueba-permisos.txt");
      expect(descarga.error).not.toBeNull();
      expect(descarga.data).toBeNull();
      const lista = await publico.storage.from("privado").list();
      expect(lista.data ?? []).toEqual([]);

      const mia = await secreto.storage.from("privado").download("prueba-permisos.txt");
      expect(await mia.data?.text()).toBe("secreto");
      await secreto.storage.from("privado").remove(["prueba-permisos.txt"]);
    });
  });
});
