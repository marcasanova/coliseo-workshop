/**
 * Los códigos de equipo que el admin ha visto al crearlos. El servidor solo guarda su hash
 * y los enseña una vez; para poder imprimir la hoja de códigos se apuntan en este navegador
 * (y solo en este): quien entre como admin desde otro ordenador no los verá.
 */
const CLAVE = "coliseo_codigos_de_equipo";

type Codigos = Record<string, string>;

function guardar(codigos: Codigos): void {
  try {
    window.localStorage.setItem(CLAVE, JSON.stringify(codigos));
  } catch {
    // Sin almacenamiento (modo privado estricto): los códigos se ven solo al crearlos.
  }
}

/** Los códigos apuntados, por id de equipo. */
export function codigosApuntados(): Codigos {
  try {
    const guardado: unknown = JSON.parse(window.localStorage.getItem(CLAVE) ?? "{}");
    if (typeof guardado !== "object" || guardado === null || Array.isArray(guardado)) {
      return {};
    }
    const codigos: Codigos = {};
    for (const [equipoId, codigo] of Object.entries(guardado)) {
      if (typeof codigo === "string") {
        codigos[equipoId] = codigo;
      }
    }
    return codigos;
  } catch {
    return {};
  }
}

export function apuntarCodigo(equipoId: string, codigo: string): void {
  guardar({ ...codigosApuntados(), [equipoId]: codigo });
}

/** Borra los códigos de los equipos que ya no existen. */
export function quedarseCon(equipoIds: readonly string[]): void {
  const codigos = codigosApuntados();
  guardar(Object.fromEntries(Object.entries(codigos).filter(([equipoId]) => equipoIds.includes(equipoId))));
}

export function olvidarCodigos(): void {
  try {
    window.localStorage.removeItem(CLAVE);
  } catch {
    // Nada que borrar.
  }
}
