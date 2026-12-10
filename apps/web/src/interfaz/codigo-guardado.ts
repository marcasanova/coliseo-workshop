/**
 * El código con el que ha entrado el equipo, guardado en la pestaña para poder copiarlo
 * en el notebook desde el panel. El servidor no puede enseñarlo: solo guarda su hash.
 * Se borra al salir y al cerrar la pestaña.
 */
const CLAVE = "coliseo_codigo";

export function guardarCodigo(codigo: string): void {
  try {
    window.sessionStorage.setItem(CLAVE, codigo.trim().toUpperCase());
  } catch {
    // Sin almacenamiento (modo privado estricto): el panel dirá que use el código con el que entró.
  }
}

export function leerCodigo(): string | null {
  try {
    return window.sessionStorage.getItem(CLAVE);
  } catch {
    return null;
  }
}

export function olvidarCodigo(): void {
  try {
    window.sessionStorage.removeItem(CLAVE);
  } catch {
    // Nada que borrar.
  }
}
