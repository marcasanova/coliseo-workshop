/**
 * Límite de intentos fallidos por dirección IP, en memoria.
 *
 * Solo cuenta los fallos (códigos o contraseñas incorrectos), nunca las peticiones
 * correctas: toda la clase sale a internet con la misma IP de la universidad y no
 * se la puede bloquear por usar la web con normalidad.
 */
export interface LimiteDeIntentos {
  /** Si esa dirección ha superado el máximo de fallos dentro de la ventana. */
  bloqueado(direccion: string, ahora: number): boolean;
  apuntarFallo(direccion: string, ahora: number): void;
  /** Cuántas direcciones tienen fallos recientes (para los tests). */
  direccionesVigiladas(): number;
}

export function crearLimiteDeIntentos(opciones: { maximo: number; ventanaMs: number }): LimiteDeIntentos {
  const { maximo, ventanaMs } = opciones;
  /** Momento de cada fallo reciente, por dirección. */
  const fallos = new Map<string, number[]>();

  function recientes(direccion: string, ahora: number): number[] {
    const vigentes = (fallos.get(direccion) ?? []).filter((momento) => ahora - momento < ventanaMs);
    if (vigentes.length > 0) fallos.set(direccion, vigentes);
    else fallos.delete(direccion);
    return vigentes;
  }

  return {
    bloqueado: (direccion, ahora) => recientes(direccion, ahora).length > maximo,
    apuntarFallo(direccion, ahora) {
      // De paso se limpian las direcciones cuyos fallos ya han caducado.
      for (const otra of fallos.keys()) recientes(otra, ahora);
      fallos.set(direccion, [...recientes(direccion, ahora), ahora]);
    },
    direccionesVigiladas: () => fallos.size,
  };
}
