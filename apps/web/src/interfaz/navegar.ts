/** Lleva el navegador a otra página, recargando. Aparte, para poder sustituirlo en los tests. */
export function irA(ruta: string): void {
  window.location.assign(ruta);
}

/** Pregunta antes de hacer algo que no tiene vuelta atrás. */
export function confirmar(pregunta: string): boolean {
  return window.confirm(pregunta);
}

/** Abre el diálogo de impresión del navegador. */
export function imprimir(): void {
  window.print();
}
