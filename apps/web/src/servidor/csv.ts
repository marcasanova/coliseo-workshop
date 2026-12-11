/** Parte un texto CSV en celdas, respetando las comillas. */
function celdas(texto: string): string[][] {
  const filas: string[][] = [];
  let fila: string[] = [];
  let celda = "";
  let entreComillas = false;

  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (entreComillas) {
      if (c === '"' && texto[i + 1] === '"') {
        celda += '"';
        i++;
      } else if (c === '"') {
        entreComillas = false;
      } else {
        celda += c;
      }
    } else if (c === '"') {
      entreComillas = true;
    } else if (c === ",") {
      fila.push(celda);
      celda = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && texto[i + 1] === "\n") i++;
      fila.push(celda);
      filas.push(fila);
      fila = [];
      celda = "";
    } else {
      celda += c;
    }
  }
  if (celda !== "" || fila.length > 0) {
    fila.push(celda);
    filas.push(fila);
  }
  // Las líneas en blanco no son filas.
  return filas.filter((f) => f.length > 1 || f[0] !== "");
}

/** Lee un CSV con cabecera: una fila por línea, como objeto columna → texto. */
export function leerCsv(texto: string): Array<Record<string, string>> {
  const [cabecera, ...filas] = celdas(texto.replace(/^\uFEFF/, ""));
  if (!cabecera) {
    return [];
  }
  return filas.map((fila) =>
    Object.fromEntries(cabecera.map((columna, i) => [columna, fila[i] ?? ""])),
  );
}
