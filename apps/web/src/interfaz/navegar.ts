/** Lleva el navegador a otra página, recargando. Aparte, para poder sustituirlo en los tests. */
export function irA(ruta: string): void {
  window.location.assign(ruta);
}
