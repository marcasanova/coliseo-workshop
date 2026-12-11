"use client";

import type { Arma, Armadura } from "@coliseo/motor";
import type { CSSProperties, JSX, ReactNode } from "react";

/** Lo que hace el personaje en la escena. */
export type Pose = "reposo" | "atacar" | "fuerte" | "defender";

export interface EstadoDePersonaje {
  /** Por defecto "reposo". */
  pose?: Pose;
  /** Ha caído: tumbado en el suelo, ojos en X, estrellas dando vueltas. */
  ko?: boolean;
  /** Acaba de recibir daño en este turno: sacudida y cara de dolor. */
  golpeado?: boolean;
  /** Le queda poca vida y pega más fuerte: cara de enfado y humo. */
  furia?: boolean;
  /** Fatiga: gotas de sudor, lengua fuera. */
  cansado?: boolean;
  /** Por defecto "derecha"; "izquierda" es el mismo dibujo en espejo. */
  mirando?: "derecha" | "izquierda";
  className?: string;
}

/*
 * Todos los personajes comparten lienzo: 360 × 300, mirando a la derecha, con los pies en
 * y = 288. Delante queda sitio para las estocadas y para caer tumbado sin salirse, y detrás
 * para levantar el arma.
 * Los colores salen de variables CSS (gladiador.css) y las poses mueven grupos con
 * `transform` en CSS: cada grupo que se mueve tiene su punto de giro en el origen local
 * (ver `Pivote`), así que basta con `rotate()` y `translate()` sin calcular orígenes.
 */
const ANCHO = 360;
const ALTO = 300;
/** Los dibujos están hechos para un lienzo de 320 y se corren a la derecha para dejar sitio detrás. */
const MARGEN = 20;
const SUELO = 288;

interface Punto {
  x: number;
  y: number;
}

type Expresion = "normal" | "grito" | "susto" | "dolor" | "furia" | "cansado" | "ko";

/** La cara que toca según el estado; lo más grave manda. */
function expresionDe({ pose = "reposo", ko, golpeado, furia, cansado }: EstadoDePersonaje): Expresion {
  if (ko) return "ko";
  if (golpeado) return "dolor";
  if (furia) return "furia";
  if (cansado) return "cansado";
  if (pose === "atacar" || pose === "fuerte") return "grito";
  if (pose === "defender") return "susto";
  return "normal";
}

function clasesDe(tipo: string, estado: EstadoDePersonaje, extra: string[] = []): string {
  const { pose = "reposo", ko, golpeado, furia, cansado, mirando = "derecha", className } = estado;
  return [
    "personaje",
    tipo,
    ...extra,
    `personaje--${pose}`,
    ko && "personaje--ko",
    golpeado && "personaje--golpeado",
    furia && "personaje--furia",
    cansado && "personaje--cansado",
    mirando === "izquierda" && "personaje--izquierda",
    className,
  ]
    .filter(Boolean)
    .join(" ");
}

/** Redondea para que los trazados generados no lleven quince decimales. */
const r = (n: number) => Math.round(n * 10) / 10;

/* ------------------------------------------------------------------ */
/* Piezas comunes                                                      */
/* ------------------------------------------------------------------ */

/** El `<svg>` de cualquier personaje, con el grupo que lo da la vuelta cuando mira a la izquierda. */
function Lienzo({ clases, estilo, children }: { clases: string; estilo?: CSSProperties; children: ReactNode }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${ANCHO} ${ALTO}`}
      className={clases}
      style={estilo}
      aria-hidden="true"
      focusable="false"
    >
      <Pivote x={ANCHO / 2} y={ALTO / 2} clase="personaje__espejo">
        <g transform={`translate(${MARGEN} 0)`}>{children}</g>
      </Pivote>
    </svg>
  );
}

/**
 * Grupo que gira o se desplaza alrededor de (x, y): dentro se dibuja en coordenadas del lienzo.
 * `escala` agranda el contenido desde ese mismo punto.
 */
function Pivote({ x, y, clase, escala, children }: { x: number; y: number; clase: string; escala?: number; children: ReactNode }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className={clase}>
        <g transform={`${escala ? `scale(${escala}) ` : ""}translate(${-x} ${-y})`}>{children}</g>
      </g>
    </g>
  );
}

/**
 * Miembros, astas y correas: primero todos los trazos de tinta anchos y encima los de color,
 * así quedan tubos con contorno y las uniones entre ellos no se marcan.
 */
function Tubos({ trazos, ancho, color, borde = 10 }: { trazos: string[]; ancho: number; color: string; borde?: number }) {
  return (
    <>
      {trazos.map((d) => (
        <path key={`t${d}`} d={d} strokeWidth={ancho + borde} />
      ))}
      {trazos.map((d) => (
        <path key={`c${d}`} d={d} className={`t-${color}`} strokeWidth={ancho} />
      ))}
    </>
  );
}

/** Forma rellena con detalles planos (sombras, brillos) dentro y el contorno encima de todo. */
function Forma({ d, clase, children }: { d: string; clase: string; children?: ReactNode }) {
  return (
    <>
      <path d={d} className={`${clase} sin-borde`} />
      {children}
      <path d={d} />
    </>
  );
}

function Sombra({ x, ancho }: { x: number; ancho: number }) {
  return (
    <Pivote x={x} y={SUELO + 1} clase="mueve personaje__sombra">
      <ellipse cx={x} cy={SUELO + 1} rx={ancho} ry={7} className="f-sombra sin-borde" />
    </Pivote>
  );
}

function estrella(cx: number, cy: number, fuera: number, dentro: number, puntas: number, giro = -90): string {
  const puntos: string[] = [];
  for (let i = 0; i < puntas * 2; i++) {
    const radio = i % 2 === 0 ? fuera : dentro;
    const angulo = ((giro + (180 / puntas) * i) * Math.PI) / 180;
    puntos.push(`${r(cx + radio * Math.cos(angulo))} ${r(cy + radio * Math.sin(angulo))}`);
  }
  return `M ${puntos.join(" L ")} Z`;
}

/** Estallido de cómic donde entra el golpe. */
function Impacto({ x, y }: { x: number; y: number }) {
  const picos: string[] = [];
  const radios = [30, 15, 26, 13, 32, 16, 24, 12, 29, 15, 25, 13, 31, 14, 23, 12];
  radios.forEach((radio, i) => {
    const angulo = ((i * 360) / radios.length - 80) * (Math.PI / 180);
    picos.push(`${r(radio * Math.cos(angulo))} ${r(radio * Math.sin(angulo))}`);
  });
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className="efecto-impacto">
        <path className="f-amarillo" d={`M ${picos.join(" L ")} Z`} />
        <path className="f-blanco fino" d={estrella(0, 0, 13, 6, 6, -75)} />
      </g>
    </g>
  );
}

/** Estrellas dando vueltas alrededor de la cabeza de quien ha caído. */
function Estrellas({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`} className="efecto-estrellas">
      {[0, 1, 2].map((i) => (
        <g key={i} className={`efecto-estrella efecto-estrella--${i + 1}`}>
          <path className="f-amarillo fino" d={estrella(0, 0, 9, 4, 5)} />
        </g>
      ))}
    </g>
  );
}

const NUBE =
  "M -13 7 C -23 7 -23 -7 -13 -7 C -11 -17 3 -18 6 -10 C 14 -16 25 -4 16 3 C 19 11 4 14 1 8 C -3 14 -13 13 -13 7 Z";

/** Humo de enfado. */
function Humo({ x, y, retraso, giro = 0 }: { x: number; y: number; retraso: number; giro?: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${giro})`}>
      <g className="efecto-humo" style={{ animationDelay: `${retraso}s` }}>
        <path className="f-blanco fino" d={NUBE} />
      </g>
    </g>
  );
}

/** Gota de sudor que salta de la frente. */
function Gota({ x, y, giro, retraso }: { x: number; y: number; giro: number; retraso: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${giro})`}>
      <g className="efecto-sudor" style={{ animationDelay: `${retraso}s` }}>
        <path
          className="f-sudor fino"
          d="M 0 -11 C 5 -4 8 1 8 5 C 8 10 4 12 0 12 C -4 12 -8 10 -8 5 C -8 1 -5 -4 0 -11 Z"
        />
        <path className="f-blanco sin-borde" d="M -4 3 C -4 0 -2 -3 -1 -4 C -1 -1 -2 2 -2 5 Z" />
      </g>
    </g>
  );
}

/* ------------------------------------------------------------------ */
/* Caras                                                               */
/* ------------------------------------------------------------------ */

/** Ojos según la expresión. `a` es el ojo de atrás y `b` el de delante (junto a la nariz). */
function Ojos({ expresion, a, b }: { expresion: Expresion; a: Punto; b: Punto }) {
  if (expresion === "ko") {
    const x = (o: Punto) => `M ${o.x - 6} ${o.y - 6} L ${o.x + 6} ${o.y + 6} M ${o.x + 6} ${o.y - 6} L ${o.x - 6} ${o.y + 6}`;
    return <path d={`${x(a)} ${x(b)}`} />;
  }
  if (expresion === "dolor") {
    return (
      <path
        d={`M ${a.x - 7} ${a.y - 7} L ${a.x + 5} ${a.y} L ${a.x - 7} ${a.y + 6} M ${b.x + 7} ${b.y - 7} L ${b.x - 5} ${b.y} L ${b.x + 7} ${b.y + 6}`}
      />
    );
  }
  const alto = expresion === "susto" ? 12 : 10.5;
  const pupila = expresion === "furia" || expresion === "susto" ? 2.6 : 3.4;
  const mirada: Punto =
    expresion === "susto" ? { x: 1, y: 0 } : expresion === "cansado" ? { x: 2, y: 4 } : { x: 3, y: 2 };
  return (
    <g>
      {[a, b].map((o, i) => (
        <g key={i}>
          <ellipse cx={o.x} cy={o.y} rx={i === 0 ? 7.5 : 7} ry={i === 0 ? alto : alto - 0.5} className="f-blanco fino" />
          <circle cx={o.x + mirada.x} cy={o.y + mirada.y} r={pupila} className="f-tinta sin-borde" />
          {expresion === "cansado" && (
            <path
              className="f-cara fino"
              d={`M ${o.x - 8} ${o.y + 1} C ${o.x - 8} ${o.y - 14} ${o.x + 8} ${o.y - 14} ${o.x + 8} ${o.y + 1} Z`}
            />
          )}
        </g>
      ))}
    </g>
  );
}

function cejas(expresion: Expresion, a: Punto, b: Punto): string | null {
  switch (expresion) {
    case "ko":
      return null;
    case "normal":
      return `M ${a.x - 8} ${a.y - 12} Q ${a.x} ${a.y - 18} ${a.x + 7} ${a.y - 13} M ${b.x - 6} ${b.y - 12} Q ${b.x + 1} ${b.y - 17} ${b.x + 8} ${b.y - 13}`;
    case "grito":
      return `M ${a.x - 8} ${a.y - 17} L ${a.x + 7} ${a.y - 10} M ${b.x - 6} ${b.y - 10} L ${b.x + 9} ${b.y - 17}`;
    case "furia":
      return `M ${a.x - 9} ${a.y - 20} L ${a.x + 8} ${a.y - 8} M ${b.x - 7} ${b.y - 8} L ${b.x + 10} ${b.y - 20}`;
    case "susto":
      return `M ${a.x - 8} ${a.y - 12} Q ${a.x - 1} ${a.y - 18} ${a.x + 7} ${a.y - 20} M ${b.x - 6} ${b.y - 20} Q ${b.x + 2} ${b.y - 18} ${b.x + 9} ${b.y - 12}`;
    case "dolor":
      return `M ${a.x - 9} ${a.y - 10} L ${a.x + 7} ${a.y - 17} M ${b.x - 6} ${b.y - 17} L ${b.x + 10} ${b.y - 10}`;
    case "cansado":
      return `M ${a.x - 8} ${a.y - 11} L ${a.x + 7} ${a.y - 15} M ${b.x - 6} ${b.y - 15} L ${b.x + 9} ${b.y - 11}`;
  }
}

/** Boca dibujada alrededor de (0, 0); unos 34 de ancho. */
function Boca({ expresion, x, y, escala = 1 }: { expresion: Expresion; x: number; y: number; escala?: number }) {
  let dibujo: ReactNode;
  switch (expresion) {
    case "normal":
      dibujo = <path d="M -15 -3 Q -2 6 12 -3 M 10 -6 Q 14 -4 13 0" />;
      break;
    case "grito":
      dibujo = (
        <>
          <path className="f-tinta" d="M -16 -6 C -14 15 10 19 18 -4 C 6 0 -6 -1 -16 -6 Z" />
          <path className="f-rojo sin-borde" d="M -7 8 C -2 3 8 3 12 7 C 6 12 -2 12 -7 8 Z" />
        </>
      );
      break;
    case "susto":
      dibujo = <ellipse cx={-1} cy={2} rx={5} ry={6} className="f-tinta" />;
      break;
    case "dolor":
      dibujo = (
        <>
          <path className="f-tinta" d="M -16 -2 C -8 -8 8 -9 17 -4 C 14 11 -10 13 -16 -2 Z" />
          <path className="f-blanco fino" d="M -12 -4 C -4 -8 8 -8 14 -5 L 13 0 C 6 -3 -4 -3 -11 0 Z" />
        </>
      );
      break;
    case "furia":
      dibujo = (
        <>
          <path className="f-blanco" d="M -16 -6 L 16 -8 C 17 0 15 6 13 8 L -12 9 C -15 4 -16 -1 -16 -6 Z" />
          <path className="fino" d="M -15 1 L 15 0 M -8 -7 L -7 9 M 0 -7 L 0 9 M 8 -8 L 7 8" />
        </>
      );
      break;
    case "cansado":
      dibujo = (
        <>
          <path className="f-tinta" d="M -14 -3 C -8 -7 8 -7 14 -3 C 10 5 -10 5 -14 -3 Z" />
          <path className="f-rojo" d="M -5 0 C -5 13 -1 19 4 19 C 10 19 12 11 10 0 Z" />
          <path className="fino" d="M 2.5 4 L 2.5 12" />
        </>
      );
      break;
    case "ko":
      dibujo = (
        <>
          <path d="M -16 0 Q -11 -5 -6 0 T 4 0 T 14 0" />
          <path className="f-rojo" d="M 2 1 C 2 11 6 15 11 14 C 16 13 16 5 13 0 Z" />
        </>
      );
      break;
  }
  return <g transform={`translate(${x} ${y}) scale(${escala})`}>{dibujo}</g>;
}

/* ------------------------------------------------------------------ */
/* Gladiador                                                           */
/* ------------------------------------------------------------------ */

interface Complexion {
  pierna: number;
  brazo: number;
  pie: number;
}

const COMPLEXION: Record<Armadura, Complexion> = {
  ligera: { pierna: 12, brazo: 12, pie: 54 },
  media: { pierna: 19, brazo: 16, pie: 58 },
  pesada: { pierna: 23, brazo: 19, pie: 62 },
};

/* Esqueleto común a las tres armaduras (lo que cambia es el volumen que se dibuja encima). */
const CADERA_ATRAS: Punto = { x: 106, y: 232 };
const CADERA_DELANTE: Punto = { x: 146, y: 232 };
const TOBILLO_ATRAS: Punto = { x: 100, y: 268 };
const TOBILLO_DELANTE: Punto = { x: 154, y: 268 };
const HOMBRO_ARMA: Punto = { x: 158, y: 158 };
const MANO_ARMA: Punto = { x: 196, y: 206 };
const HOMBRO_ESCUDO: Punto = { x: 106, y: 160 };
const MANO_ESCUDO: Punto = { x: 100, y: 206 };
const CENTRO_ESCUDO: Punto = { x: 98, y: 206 };
/** El cuerpo se inclina y se agacha alrededor de la cintura. */
const CINTURA: Punto = { x: 132, y: 228 };
const PIES: Punto = { x: 130, y: SUELO };
const OJO_ATRAS: Punto = { x: 152, y: 104 };
const OJO_DELANTE: Punto = { x: 169, y: 102 };

/** Grupo que se inclina con el tronco; dentro, la respiración. */
function Arriba({ children }: { children: ReactNode }) {
  return (
    <Pivote x={CINTURA.x} y={CINTURA.y} clase="mueve personaje__arriba">
      <g className="personaje__respira">{children}</g>
    </Pivote>
  );
}

/** Pie enorme con sandalia: talón atrás, dedos gordos y redondos delante. */
function Pie({ talon: x, largo: p }: { talon: number; largo: number }) {
  const s = SUELO;
  return (
    <g>
      <path
        className="f-cuero-osc"
        d={`M ${x} ${s - 5} L ${x + p} ${s - 5} C ${x + p + 9} ${s - 5} ${x + p + 9} ${s + 2} ${x + p} ${s + 2} L ${x} ${s + 2} C ${x - 8} ${s + 2} ${x - 8} ${s - 5} ${x} ${s - 5} Z`}
      />
      <path
        className="f-piel"
        d={`M ${x + 4} ${s - 4} C ${x - 7} ${s - 5} ${x - 7} ${s - 25} ${x + 6} ${s - 27} C ${x + 14} ${s - 28} ${r(x + p * 0.38)} ${s - 24} ${r(x + p * 0.55)} ${s - 28} C ${r(x + p * 0.8)} ${s - 34} ${x + p + 9} ${s - 24} ${x + p + 5} ${s - 11} C ${x + p + 3} ${s - 4} ${x + p - 5} ${s - 4} ${x + p - 9} ${s - 4} Z`}
      />
      <path className="fino" d={`M ${x + p - 2} ${s - 6} q -4 -6 1 -12 M ${x + p - 11} ${s - 5} q -4 -6 0 -11`} />
      <Tubos
        trazos={[`M ${x + 9} ${s - 25} Q ${x + 20} ${s - 12} ${r(x + p * 0.55)} ${s - 27}`, `M ${x} ${s - 20} L ${x + 15} ${s - 27}`]}
        ancho={4}
        borde={5}
        color="cuero"
      />
    </g>
  );
}

function Pierna({ cadera, tobillo, armadura, clase }: { cadera: Punto; tobillo: Punto; armadura: Armadura; clase: string }) {
  const { pierna: ancho, pie } = COMPLEXION[armadura];
  const { x, y } = tobillo;
  const d = `M ${cadera.x} ${cadera.y} C ${cadera.x - 3} ${cadera.y + 14} ${x - 5} ${y - 14} ${x} ${y}`;
  const media = ancho / 2 + 3;
  return (
    <Pivote x={cadera.x} y={cadera.y} clase={`mueve ${clase}`}>
      <Tubos trazos={[d]} ancho={ancho} color="piel" />
      {armadura === "pesada" ? (
        <g>
          <path
            className="f-metal"
            d={`M ${x - 15} ${y - 26} C ${x - 15} ${y - 35} ${x + 15} ${y - 35} ${x + 15} ${y - 26} L ${x + 13} ${y - 3} C ${x + 6} ${y + 1} ${x - 6} ${y + 1} ${x - 13} ${y - 3} Z`}
          />
          <path className="fino" d={`M ${x + 2} ${y - 31} L ${x + 2} ${y - 2}`} />
        </g>
      ) : (
        <Tubos
          trazos={[
            `M ${x - media} ${y - 6} Q ${x} ${y - 1} ${x + media} ${y - 7}`,
            `M ${x - media} ${y - 17} Q ${x} ${y - 12} ${x + media} ${y - 18}`,
          ]}
          ancho={4}
          borde={5}
          color="cuero"
        />
      )}
      <Pivote x={x} y={y} clase="mueve personaje__pie">
        <Pie talon={x - 16} largo={pie} />
      </Pivote>
    </Pivote>
  );
}

/** Bajo de una falda, de derecha a izquierda: en ondas o, si va rota, en picos. */
function bajo(izq: number, der: number, y: number, picos: boolean): string {
  const tramos = 5;
  const paso = (der - izq) / tramos;
  let d = "";
  for (let i = 1; i <= tramos; i++) {
    const x = r(der - paso * i);
    const medio = r(x + paso / 2);
    d += picos ? ` L ${medio} ${y + (i % 2 ? 11 : 6)} L ${x} ${y}` : ` Q ${medio} ${y + 10} ${x} ${y}`;
  }
  return d;
}

function faldellin(izq: number, der: number, arriba: number, abajo: number, vuelo: number): string {
  return `M ${izq + vuelo} ${arriba} L ${der - vuelo} ${arriba} L ${der} ${abajo}${bajo(izq, der, abajo, false)} Z`;
}

function pliegues(izq: number, der: number, arriba: number, abajo: number): string {
  const paso = (der - izq) / 5;
  const lineas: string[] = [];
  for (let i = 1; i < 5; i++) {
    const x = r(izq + paso * i);
    lineas.push(`M ${r(x + (x - 134) * -0.25)} ${arriba + 8} L ${x} ${abajo - 2}`);
  }
  return lineas.join(" ");
}

function Pteruges({ desde, hasta, arriba, largo, clase }: { desde: number; hasta: number; arriba: number; largo: number; clase: string }) {
  const tiras: number[] = [];
  for (let x = desde; x <= hasta; x += 14) tiras.push(x);
  return (
    <g>
      {tiras.map((x) => (
        <path
          key={x}
          className={clase}
          d={`M ${x} ${arriba} L ${x} ${arriba + largo} C ${x} ${arriba + largo + 6} ${x + 12} ${arriba + largo + 6} ${x + 12} ${arriba + largo} L ${x + 12} ${arriba} Z`}
        />
      ))}
    </g>
  );
}

const PETO_MEDIA =
  "M 108 146 C 92 150 84 170 86 190 C 87 204 94 212 108 214 L 166 214 C 182 212 190 196 188 178 C 186 160 174 148 156 144 C 140 141 122 142 108 146 Z";
const CORAZA_PESADA =
  "M 104 142 C 84 148 74 170 76 192 C 78 210 88 220 104 222 L 172 222 C 190 220 198 202 196 180 C 194 160 180 146 160 142 C 140 138 120 138 104 142 Z";
const TORSO_LIGERA =
  "M 118 148 C 108 154 106 174 110 194 C 112 206 118 212 126 212 L 154 212 C 164 210 170 198 168 182 C 166 164 160 152 150 148 C 138 145 128 145 118 148 Z";

function Torso({ armadura }: { armadura: Armadura }) {
  if (armadura === "ligera") {
    const tunica = `M 151 147 C 162 153 169 166 168 182 C 169 196 166 206 163 211 L 174 243${bajo(96, 174, 243, true)} L 108 211 C 106 205 106 195 108 186 C 108 177 110 169 114 164 C 128 166 142 160 151 147 Z`;
    return (
      <g>
        <path className="f-piel" d={TORSO_LIGERA} />
        <path className="fino" d="M 122 158 Q 128 162 136 159" />
        <Forma d={tunica} clase="f-c2">
          <path className="f-c2-osc sin-borde" d="M 114 166 C 110 172 108 182 108 192 C 108 202 110 208 112 212 L 104 241 L 98 243 L 108 211 C 106 200 106 180 114 166 Z" />
        </Forma>
        <path className="fino" d="M 124 222 L 121 241 M 142 222 L 142 243 M 158 220 L 161 241" />
        <path className="f-cuero" d="M 107 204 C 124 211 150 211 169 202 L 169 211 C 150 219 124 219 107 213 Z" />
        <Tubos trazos={["M 119 150 C 132 168 150 188 164 205"]} ancho={6} borde={6} color="cuero-osc" />
        <circle cx={134} cy={213} r={4} className="f-amarillo fino" />
      </g>
    );
  }
  if (armadura === "media") {
    return (
      <g>
        <path className="f-c2" d={faldellin(88, 182, 204, 241, 6)} />
        <path className="fino" d={pliegues(88, 182, 204, 241)} />
        <Pteruges desde={94} hasta={166} arriba={206} largo={20} clase="f-cuero" />
        <Forma d={PETO_MEDIA} clase="f-metal">
          <path
            className="f-metal-osc sin-borde"
            d="M 108 146 C 92 150 84 170 86 190 C 87 204 94 212 108 214 L 113 214 C 101 200 99 170 113 146 Z"
          />
          <path className="f-blanco sin-borde" d="M 166 154 C 178 160 184 170 184 182 C 179 173 172 165 162 159 Z" />
        </Forma>
        <path className="fino" d="M 128 176 C 140 188 160 188 172 172 M 150 150 Q 154 160 150 168" />
        <path className="f-cuero-osc" d="M 86 194 C 112 203 162 203 189 192 L 189 206 C 162 217 112 217 86 208 Z" />
        <rect x={150} y={197} width={18} height={14} rx={3} className="f-amarillo" />
      </g>
    );
  }
  const bandas = [160, 176, 192, 207];
  return (
    <g>
      <path className="f-c2" d={faldellin(80, 192, 214, 247, 6)} />
      <path className="fino" d={pliegues(80, 192, 214, 247)} />
      <Pteruges desde={86} hasta={176} arriba={214} largo={22} clase="f-cuero-osc" />
      <Forma d={CORAZA_PESADA} clase="f-metal">
        <path className="f-metal-osc sin-borde" d="M 78 178 C 110 186 160 186 196 174 L 196 190 C 160 202 110 202 77 194 Z" />
        <path className="f-metal-osc sin-borde" d="M 79 207 C 110 214 160 214 194 202 L 190 214 C 160 224 110 224 84 216 Z" />
        <path
          className="f-metal-osc sin-borde"
          d="M 104 142 C 84 148 74 170 76 192 C 78 210 88 220 104 222 L 110 222 C 96 204 94 168 110 142 Z"
        />
        <path className="f-blanco sin-borde" d="M 172 152 C 184 158 190 168 191 178 C 186 170 178 162 168 157 Z" />
      </Forma>
      <path className="fino" d={bandas.map((y) => `M 78 ${y} C 110 ${y + 8} 160 ${y + 8} 195 ${y - 4}`).join(" ")} />
      <path className="f-cuero-osc" d="M 78 210 C 110 220 160 220 196 206 L 194 222 C 160 234 110 234 82 224 Z" />
      {[96, 120, 144, 168].map((x) => (
        <circle key={x} cx={x} cy={x < 150 ? 223 : 221} r={3} className="f-amarillo fino" />
      ))}
      <path d="M 112 146 C 130 153 150 153 170 144" />
    </g>
  );
}

function Nariz({ armadura }: { armadura: Armadura }) {
  if (armadura === "ligera") {
    return (
      <g>
        <path
          className="f-cara"
          d="M 164 106 C 178 104 198 112 204 124 C 208 134 196 140 186 136 C 176 132 166 124 164 114 Z"
        />
        <path className="fino" d="M 184 129 q 4 3 8 1" />
        <ellipse cx={194} cy={119} rx={4} ry={2.5} className="f-blanco sin-borde" transform="rotate(30 194 119)" />
      </g>
    );
  }
  if (armadura === "pesada") {
    return (
      <g>
        <path
          className="f-cara"
          d="M 168 116 C 168 104 184 101 195 105 C 207 110 209 126 201 134 C 193 141 176 141 170 133 C 166 128 166 122 168 116 Z"
        />
        <path className="fino" d="M 180 131 q 4 3 8 0" />
        <ellipse cx={196} cy={113} rx={5} ry={3} className="f-blanco sin-borde" transform="rotate(30 196 113)" />
      </g>
    );
  }
  return (
    <g>
      <ellipse cx={184} cy={121} rx={16} ry={13} className="f-cara" />
      <ellipse cx={189} cy={114} rx={4.5} ry={2.8} className="f-blanco sin-borde" transform="rotate(25 189 114)" />
    </g>
  );
}

/** Penacho en arco, como un cepillo visto de lado. */
function Penacho({ cx, cy, fuera, dentro }: { cx: number; cy: number; fuera: Punto; dentro: Punto }) {
  const medio = { x: (fuera.x + dentro.x) / 2, y: (fuera.y + dentro.y) / 2 };
  const arco = (a: Punto, b: Punto) =>
    `M ${cx - a.x} ${cy} A ${a.x} ${a.y} 0 0 1 ${cx + a.x} ${cy} L ${cx + b.x} ${cy} A ${b.x} ${b.y} 0 0 0 ${cx - b.x} ${cy} Z`;
  const cerdas: string[] = [];
  for (let grados = 196; grados <= 344; grados += 12) {
    const a = (grados * Math.PI) / 180;
    const desde = { x: cx + medio.x * 0.92 * Math.cos(a), y: cy + medio.y * 0.92 * Math.sin(a) };
    const hasta = { x: cx + fuera.x * 0.9 * Math.cos(a), y: cy + fuera.y * 0.9 * Math.sin(a) };
    cerdas.push(`M ${r(desde.x)} ${r(desde.y)} L ${r(hasta.x)} ${r(hasta.y)}`);
  }
  return (
    <Forma d={arco(fuera, dentro)} clase="f-c1">
      <path className="f-c1-osc sin-borde" d={arco(medio, dentro)} />
      <path className="fino" d={cerdas.join(" ")} />
    </Forma>
  );
}

function Casco({ armadura }: { armadura: Armadura }) {
  if (armadura === "ligera") {
    const gorro = "M 104 112 C 100 86 118 70 144 70 C 168 70 184 84 184 100 C 170 94 152 92 136 96 C 122 100 112 106 104 112 Z";
    return (
      <g>
        {[-28, 0, 28].map((giro) => (
          <ellipse
            key={giro}
            cx={144}
            cy={52}
            rx={6.5}
            ry={15}
            className="f-c1"
            transform={`rotate(${giro} 144 70)`}
          />
        ))}
        <Forma d={gorro} clase="f-cuero">
          <path className="f-cuero-osc sin-borde" d="M 104 112 C 100 86 118 70 144 70 C 126 76 114 92 112 106 Z" />
        </Forma>
        <path className="fino" d="M 144 71 C 140 80 138 88 136 96 M 110 104 C 128 92 156 88 180 96" />
        <circle cx={144} cy={70} r={4.5} className="f-cuero-osc fino" />
      </g>
    );
  }
  if (armadura === "media") {
    const casco =
      "M 100 116 C 94 88 114 64 146 64 C 172 64 188 78 190 89 C 194 91 197 94 197 98 C 190 98 183 96 178 93 C 160 86 130 90 112 104 C 108 108 106 114 104 120 Z";
    return (
      <g>
        <Penacho cx={146} cy={84} fuera={{ x: 46, y: 62 }} dentro={{ x: 30, y: 10 }} />
        <path className="f-metal-osc" d="M 137 64 L 139 54 L 153 54 L 155 64 Z" />
        <Forma d={casco} clase="f-metal">
          <path className="f-metal-osc sin-borde" d="M 100 116 C 94 88 114 64 146 64 C 124 70 110 88 108 112 Z" />
          <path className="f-blanco sin-borde" d="M 160 70 C 172 74 182 80 186 88 C 178 84 168 78 158 74 Z" />
        </Forma>
        <path className="fino" d="M 108 106 C 128 92 160 84 188 88" />
        {[122, 140, 158, 175].map((x, i) => (
          <circle key={x} cx={x} cy={[96, 90, 87, 86][i]} r={2} className="f-metal-osc sin-borde" />
        ))}
      </g>
    );
  }
  const casco =
    "M 96 124 C 90 88 112 58 146 58 C 176 58 194 76 194 92 C 198 94 201 97 201 101 C 193 101 186 99 180 95 C 164 89 140 91 124 101 C 116 107 112 117 112 128 Z";
  const carrillera =
    "M 116 100 C 132 98 146 108 148 124 C 150 140 146 154 134 158 C 122 158 114 148 112 134 C 110 120 110 108 116 100 Z";
  return (
    <g>
      <Penacho cx={144} cy={86} fuera={{ x: 60, y: 80 }} dentro={{ x: 38, y: 12 }} />
      <path className="f-metal-osc" d="M 133 60 L 136 50 L 154 50 L 157 60 Z" />
      <path className="f-metal-osc" d="M 98 118 C 94 128 86 134 78 136 C 90 142 106 136 112 126 Z" />
      <Forma d={casco} clase="f-metal">
        <path className="f-metal-osc sin-borde" d="M 96 124 C 90 88 112 58 146 58 C 122 66 106 88 106 120 Z" />
        <path className="f-blanco sin-borde" d="M 162 64 C 176 68 188 78 190 88 C 182 82 172 74 158 69 Z" />
      </Forma>
      <path className="fino" d="M 104 112 C 124 96 160 86 192 92" />
      <Forma d={carrillera} clase="f-metal">
        <path className="f-metal-osc sin-borde" d="M 116 100 C 110 108 110 122 112 134 C 114 146 120 154 128 157 C 118 146 116 118 122 100 Z" />
      </Forma>
      {[
        [130, 112],
        [134, 146],
      ].map(([x, y]) => (
        <circle key={x + y} cx={x} cy={y} r={2.5} className="f-metal-osc fino" />
      ))}
    </g>
  );
}

function Cabeza({ armadura, expresion, furia, cansado }: { armadura: Armadura; expresion: Expresion; furia?: boolean; cansado?: boolean }) {
  const cejasDibujo = cejas(expresion, OJO_ATRAS, OJO_DELANTE);
  return (
    <Arriba>
      <Pivote x={140} y={150} clase="mueve personaje__cabeza">
        <path
          className="f-cara"
          d="M 106 112 C 106 86 122 74 144 74 C 166 74 182 90 182 110 C 184 132 176 152 154 154 C 130 156 106 140 106 112 Z"
        />
        {armadura === "pesada" && (
          <path className="f-barba sin-borde" d="M 140 132 C 146 146 164 152 180 144 L 181 138 C 182 146 178 151 160 152 C 146 152 138 144 140 132 Z" />
        )}
        <ellipse cx={114} cy={118} rx={8} ry={11} className="f-cara" />
        <path className="fino" d="M 112 112 q 6 4 1 11" />
        <Ojos expresion={expresion} a={OJO_ATRAS} b={OJO_DELANTE} />
        {cejasDibujo && <path className={expresion === "furia" ? "ceja ceja--gruesa" : "ceja"} d={cejasDibujo} />}
        <Boca expresion={expresion} x={162} y={143} />
        <Nariz armadura={armadura} />
        {armadura === "media" && expresion !== "grito" && <path className="fino" d="M 158 152 q 3 -3 6 0" />}
        <Casco armadura={armadura} />
        {furia && (
          <>
            <Humo x={92} y={96} retraso={0} giro={-20} />
            <Humo x={204} y={70} retraso={0.5} giro={15} />
          </>
        )}
        {cansado && (
          <>
            <Gota x={216} y={96} giro={35} retraso={0} />
            <Gota x={222} y={122} giro={60} retraso={0.3} />
            <Gota x={90} y={140} giro={-40} retraso={0.6} />
          </>
        )}
      </Pivote>
    </Arriba>
  );
}

function Puno({ x, y }: Punto) {
  return (
    <g>
      <path
        className="f-piel"
        d={`M ${x - 11} ${y - 4} C ${x - 12} ${y - 12} ${x + 8} ${y - 14} ${x + 11} ${y - 6} C ${x + 14} ${y + 2} ${x + 10} ${y + 11} ${x} ${y + 11} C ${x - 9} ${y + 11} ${x - 12} ${y + 4} ${x - 11} ${y - 4} Z`}
      />
      <path
        className="fino"
        d={`M ${x - 4} ${y - 8} C ${x + 2} ${y - 6} ${x + 6} ${y - 4} ${x + 8} ${y} M ${x - 6} ${y - 1} C ${x} ${y + 1} ${x + 4} ${y + 3} ${x + 6} ${y + 6}`}
      />
    </g>
  );
}

/** Arma dibujada apuntando hacia arriba con la empuñadura en (0, 0). */
function DibujoDeArma({ arma }: { arma: Arma }) {
  switch (arma) {
    case "espada":
      return (
        <g>
          <Tubos trazos={["M 0 13 L 0 -10"]} ancho={7} color="cuero-osc" />
          <circle cx={0} cy={18} r={6} className="f-amarillo" />
          <Forma
            d="M -8 -15 C -10 -40 -11 -62 -9 -72 C -6 -82 -2 -88 0 -93 C 2 -88 6 -82 9 -72 C 11 -62 10 -40 8 -15 Z"
            clase="f-metal"
          >
            <path className="f-metal-osc sin-borde" d="M 0 -15 L 0 -90 C 4 -84 8 -78 9 -72 C 11 -62 10 -40 8 -15 Z" />
            <path className="f-blanco sin-borde" d="M -5 -22 L -6 -62 L -3 -62 L -2 -22 Z" />
          </Forma>
          <path className="f-amarillo" d="M -16 -12 C -16 -19 16 -19 16 -12 C 16 -7 -16 -7 -16 -12 Z" />
        </g>
      );
    case "lanza":
      return (
        <g>
          <Tubos trazos={["M 0 72 L 0 -128"]} ancho={7} color="madera" />
          <path className="f-metal" d="M -6 68 L 6 68 L 4 80 L -4 80 Z" />
          <Forma d="M 0 -174 C 9 -161 12 -146 8 -134 L 5 -126 L -5 -126 L -8 -134 C -12 -146 -9 -161 0 -174 Z" clase="f-metal">
            <path className="f-metal-osc sin-borde" d="M 0 -170 C 9 -158 12 -146 8 -134 L 5 -126 L 0 -126 Z" />
          </Forma>
          <path className="f-cuero" d="M -6 -128 L 6 -128 L 6 -116 L -6 -116 Z" />
          <path className="fino" d="M -6 -122 L 6 -122" />
        </g>
      );
    case "hacha":
      return (
        <g>
          <Tubos trazos={["M 0 34 L 0 -86"]} ancho={9} color="madera" />
          <circle cx={0} cy={37} r={6} className="f-madera" />
          <Forma
            d="M -6 -86 C -16 -88 -30 -98 -38 -104 C -48 -88 -48 -56 -38 -40 C -30 -46 -16 -56 -6 -58 L 6 -58 C 16 -56 30 -46 38 -40 C 48 -56 48 -88 38 -104 C 30 -98 16 -88 6 -86 Z"
            clase="f-metal"
          >
            <path className="f-metal-osc sin-borde" d="M -6 -86 C -16 -88 -26 -94 -30 -97 C -34 -84 -34 -60 -30 -47 C -24 -51 -16 -56 -6 -58 Z" />
            <path className="f-metal-osc sin-borde" d="M 6 -86 C 16 -88 26 -94 30 -97 C 34 -84 34 -60 30 -47 C 24 -51 16 -56 6 -58 Z" />
            <path className="f-blanco sin-borde" d="M 39 -98 C 45 -86 45 -62 39 -48 C 41 -62 41 -84 37 -96 Z" />
          </Forma>
          <path className="f-metal-osc" d="M -7 -92 L 7 -92 L 7 -52 L -7 -52 Z" />
        </g>
      );
    case "tridente":
      return (
        <g>
          <Tubos trazos={["M 0 66 L 0 -112"]} ancho={7} color="madera" />
          <Tubos
            trazos={[
              "M 0 -112 L 0 -150",
              "M -17 -114 C -19 -124 -19 -132 -18 -142",
              "M 17 -114 C 19 -124 19 -132 18 -142",
              "M -18 -113 Q 0 -106 18 -113",
            ]}
            ancho={6}
            color="metal"
          />
          {[
            [0, -154],
            [-18, -145],
            [18, -145],
          ].map(([x, y]) => (
            <path key={x} className="f-metal" d={`M ${x - 7} ${y + 8} L ${x} ${y - 9} L ${x + 7} ${y + 8} L ${x} ${y + 4} Z`} />
          ))}
          <path className="f-cuero" d="M -6 -104 L 6 -104 L 6 -92 L -6 -92 Z" />
        </g>
      );
  }
}

function BrazoArma({ arma, armadura }: { arma: Arma; armadura: Armadura }) {
  const { brazo } = COMPLEXION[armadura];
  const { x: hx, y: hy } = MANO_ARMA;
  const d = `M ${HOMBRO_ARMA.x} ${HOMBRO_ARMA.y} C 163 182 177 198 ${hx - 4} ${hy - 2}`;
  return (
    <Arriba>
      <Pivote x={HOMBRO_ARMA.x} y={HOMBRO_ARMA.y} clase="mueve gladiador__brazo-arma">
        {armadura !== "pesada" && <Tubos trazos={["M 158 158 L 162 170"]} ancho={brazo + 9} color="c2" />}
        <Tubos trazos={[d]} ancho={brazo} color={armadura === "pesada" ? "metal" : "piel"} />
        {armadura === "pesada" ? (
          <>
            <path className="fino" d="M 154 172 L 168 166 M 160 184 L 174 176 M 168 194 L 180 186" />
            <path className="f-metal" d="M 142 156 C 144 140 164 136 176 146 C 182 152 182 162 178 168 C 168 162 154 160 142 156 Z" />
            <path className="f-metal" d="M 146 148 C 148 134 166 130 176 140 C 180 144 180 150 178 154 C 168 150 156 150 146 148 Z" />
          </>
        ) : (
          <Tubos trazos={["M 179 197 L 189 202"]} ancho={brazo + 6} borde={8} color="cuero" />
        )}
        <Pivote x={hx} y={hy} clase="mueve gladiador__arma">
          <g transform={`translate(${hx} ${hy})`}>
            <DibujoDeArma arma={arma} />
          </g>
        </Pivote>
        <Puno x={hx} y={hy} />
      </Pivote>
    </Arriba>
  );
}

function Escudo({ x, y }: Punto) {
  const remaches: Punto[] = [];
  for (let i = 0; i < 10; i++) {
    const a = (i * 36 * Math.PI) / 180;
    remaches.push({ x: r(x + 25 * Math.cos(a)), y: r(y + 36 * Math.sin(a)) });
  }
  return (
    <g>
      <ellipse cx={x - 7} cy={y} rx={30} ry={42} className="f-c1-osc" />
      <ellipse cx={x} cy={y} rx={30} ry={42} className="f-c1" />
      <ellipse cx={x} cy={y} rx={19} ry={29} className="f-c2" />
      {remaches.map((p) => (
        <circle key={`${p.x} ${p.y}`} cx={p.x} cy={p.y} r={2} className="f-tinta sin-borde" />
      ))}
      <ellipse cx={x} cy={y} rx={9} ry={11} className="f-metal" />
      <ellipse cx={x + 3} cy={y - 4} rx={3} ry={2.5} className="f-blanco sin-borde" />
    </g>
  );
}

/** Red de pescar colgando de la mano, con plomos abajo. */
function Red({ x, y }: Punto) {
  /* La red es una bolsa: estrecha en la mano y ancha abajo. (u, v) van de 0 a 1 a lo ancho y a lo alto. */
  const en = (u: number, v: number): Punto => {
    const arriba = { x: x - 6 + 12 * u, y: y + 4 };
    const abajo = { x: x - 46 + 80 * u, y: y + 74 + Math.sin(u * Math.PI) * 8 };
    const comba = Math.sin(u * Math.PI) * 10 * v * (1 - v);
    return { x: r(arriba.x + (abajo.x - arriba.x) * v - comba), y: r(arriba.y + (abajo.y - arriba.y) * v) };
  };
  const linea = (puntos: Punto[]) => `M ${puntos.map((p) => `${p.x} ${p.y}`).join(" L ")}`;
  const muestras = 24;
  const malla: string[] = [];
  const rombos = 5;
  for (let k = -rombos; k <= rombos; k++) {
    for (const sentido of [1, -1]) {
      const puntos: Punto[] = [];
      for (let i = 0; i <= muestras; i++) {
        const v = i / muestras;
        const u = sentido > 0 ? v * 0.9 + k / rombos : 1 - v * 0.9 + k / rombos;
        if (u >= 0 && u <= 1) puntos.push(en(u, v));
      }
      if (puntos.length > 1) malla.push(linea(puntos));
    }
  }
  const lado = (u: number) => linea(Array.from({ length: muestras + 1 }, (_, i) => en(u, i / muestras)));
  const fondo = Array.from({ length: 9 }, (_, i) => en(i / 8, 1));
  return (
    <g>
      <path className="red" d={[...malla, lado(0), lado(1)].join(" ")} />
      <Tubos trazos={[linea(fondo)]} ancho={4} borde={5} color="madera" />
      {fondo.map((p) => (
        <circle key={p.x} cx={p.x} cy={p.y + 3} r={3.5} className="f-metal-osc fino" />
      ))}
    </g>
  );
}

function BrazoEscudo({ arma, armadura }: { arma: Arma; armadura: Armadura }) {
  const { brazo } = COMPLEXION[armadura];
  const d = `M ${HOMBRO_ESCUDO.x} ${HOMBRO_ESCUDO.y} C 100 176 98 192 ${MANO_ESCUDO.x} ${MANO_ESCUDO.y}`;
  return (
    <Arriba>
      <Pivote x={HOMBRO_ESCUDO.x} y={HOMBRO_ESCUDO.y} clase="mueve gladiador__brazo-escudo">
        <Tubos trazos={[d]} ancho={brazo} color={armadura === "pesada" ? "metal" : "piel"} />
        {armadura === "ligera" && <Tubos trazos={["M 103 174 L 102 181"]} ancho={brazo + 5} borde={8} color="cuero" />}
        {arma === "tridente" ? (
          <>
            {armadura !== "pesada" && <Tubos trazos={["M 101 192 L 100 199"]} ancho={brazo + 6} borde={8} color="cuero" />}
            <Pivote x={MANO_ESCUDO.x} y={MANO_ESCUDO.y} clase="mueve gladiador__red">
              <Red x={MANO_ESCUDO.x} y={MANO_ESCUDO.y} />
            </Pivote>
            <Puno x={MANO_ESCUDO.x} y={MANO_ESCUDO.y} />
          </>
        ) : (
          <Pivote x={CENTRO_ESCUDO.x} y={CENTRO_ESCUDO.y} clase="mueve gladiador__escudo">
            <Escudo x={CENTRO_ESCUDO.x} y={CENTRO_ESCUDO.y} />
          </Pivote>
        )}
      </Pivote>
      {armadura === "media" && (
        <g>
          <path className="f-metal" d="M 88 170 C 86 156 100 150 112 152 C 124 154 130 162 128 170 C 116 166 100 168 88 170 Z" />
          <path className="f-metal" d="M 90 160 C 90 146 102 140 114 142 C 124 144 130 152 128 160 C 118 156 102 158 90 160 Z" />
        </g>
      )}
      {armadura === "pesada" && (
        <g>
          <path className="f-metal-osc" d="M 78 188 C 76 174 94 166 112 168 C 128 170 136 178 134 188 C 118 184 94 186 78 188 Z" />
          <path className="f-metal" d="M 80 177 C 78 163 96 155 114 157 C 130 159 138 167 136 177 C 120 173 96 175 80 177 Z" />
          <path className="f-metal" d="M 84 166 C 84 152 100 145 116 146 C 130 148 138 156 136 166 C 122 162 100 164 84 166 Z" />
          <circle cx={110} cy={154} r={2.5} className="f-metal-osc fino" />
        </g>
      )}
    </Arriba>
  );
}

export function Gladiador({
  arma,
  armadura,
  color1,
  color2,
  ...estado
}: EstadoDePersonaje & {
  arma: Arma;
  armadura: Armadura;
  /** Color principal del equipo (hex): penacho del casco y borde del escudo. */
  color1: string;
  /** Color secundario (hex): túnica / faldellín y centro del escudo. */
  color2: string;
}): JSX.Element {
  const expresion = expresionDe(estado);
  const estilo = { "--color1": color1, "--color2": color2 } as CSSProperties;
  return (
    <Lienzo clases={clasesDe("gladiador", estado, [`gladiador--${arma}`, `gladiador--${armadura}`])} estilo={estilo}>
      <Sombra x={PIES.x} ancho={armadura === "pesada" ? 78 : 70} />
      <Pivote x={PIES.x} y={PIES.y} clase="personaje__golpe">
        <Pivote x={PIES.x} y={PIES.y} clase="mueve personaje__figura">
          <Pierna cadera={CADERA_ATRAS} tobillo={TOBILLO_ATRAS} armadura={armadura} clase="personaje__pierna-atras" />
          <BrazoArma arma={arma} armadura={armadura} />
          <Pierna cadera={CADERA_DELANTE} tobillo={TOBILLO_DELANTE} armadura={armadura} clase="personaje__pierna-delante" />
          <Arriba>
            <Torso armadura={armadura} />
          </Arriba>
          <Cabeza armadura={armadura} expresion={expresion} furia={estado.furia} cansado={estado.cansado} />
          <BrazoEscudo arma={arma} armadura={armadura} />
        </Pivote>
      </Pivote>
      {estado.golpeado && !estado.ko && <Impacto x={222} y={150} />}
      {estado.ko && <Estrellas x={108} y={148} />}
    </Lienzo>
  );
}

/* ------------------------------------------------------------------ */
/* León                                                                */
/* ------------------------------------------------------------------ */

const LEON_CADERA: Punto = { x: 104, y: 232 };
const LEON_HOMBRO: Punto = { x: 190, y: 206 };
const LEON_HOMBRO_LEJOS: Punto = { x: 204, y: 204 };
const LEON_CUELLO: Punto = { x: 206, y: 180 };
const LEON_COLA: Punto = { x: 72, y: 198 };
const LEON_OJO_ATRAS: Punto = { x: 226, y: 134 };
const LEON_OJO_DELANTE: Punto = { x: 244, y: 131 };

/** Grupo que se encabrita alrededor de las patas traseras. */
function TorsoDeLeon({ children }: { children: ReactNode }) {
  return (
    <Pivote x={LEON_CADERA.x} y={LEON_CADERA.y} clase="mueve leon__torso">
      <g className="personaje__respira">{children}</g>
    </Pivote>
  );
}

/** Contorno ondulado de la melena. */
function melena(cx: number, cy: number, radio: number, bultos: number, salto: number): string {
  const punto = (grados: number, rr: number) => {
    const a = (grados * Math.PI) / 180;
    return `${r(cx + rr * Math.cos(a))} ${r(cy + rr * Math.sin(a))}`;
  };
  const paso = 360 / bultos;
  let d = `M ${punto(0, radio)}`;
  for (let i = 0; i < bultos; i++) {
    const inicio = i * paso;
    d += ` C ${punto(inicio + paso * 0.15, radio + salto)} ${punto(inicio + paso * 0.85, radio + salto)} ${punto(inicio + paso, radio)}`;
  }
  return `${d} Z`;
}

function Zarpa({ x, y, ancho, clase, garras }: { x: number; y: number; ancho: number; clase: string; garras?: boolean }) {
  return (
    <g>
      {garras &&
        [-6, 0, 6].map((dy) => (
          <path
            key={dy}
            className="f-blanco fino"
            d={`M ${x + ancho - 4} ${y + dy - 3} C ${x + ancho + 6} ${y + dy - 3} ${x + ancho + 9} ${y + dy + 2} ${x + ancho + 8} ${y + dy + 5} C ${x + ancho + 4} ${y + dy + 2} ${x + ancho} ${y + dy + 2} ${x + ancho - 4} ${y + dy + 2} Z`}
          />
        ))}
      <ellipse cx={x} cy={y} rx={ancho} ry={ancho * 0.5} className={clase} />
      <path className="fino" d={`M ${r(x + ancho * 0.35)} ${r(y + ancho * 0.48)} l 0 -6 M ${r(x + ancho * 0.7)} ${r(y + ancho * 0.35)} l -1 -5`} />
    </g>
  );
}

function CabezaDeLeon({ expresion, furia, cansado }: { expresion: Expresion; furia?: boolean; cansado?: boolean }) {
  const a = LEON_OJO_ATRAS;
  const b = LEON_OJO_DELANTE;
  const cejasDibujo = cejas(expresion, a, b);
  const orejasAtras = expresion === "susto" || expresion === "dolor";
  const colmillos = expresion === "normal" || expresion === "furia";
  // Cabezón de caricatura: la cabeza va un poco más grande que el resto.
  return (
    <Pivote x={LEON_CUELLO.x} y={LEON_CUELLO.y} clase="mueve leon__cabeza" escala={1.12}>
      <Forma d={melena(222, 148, 54, 14, 14)} clase="f-cuero-osc">
        <path className="f-cuero sin-borde" d={melena(226, 146, 43, 12, 10)} />
      </Forma>
      <path className="fino" d="M 180 132 q 8 4 12 12 M 184 168 q 8 -2 14 -10 M 206 194 q 2 -8 8 -12 M 252 98 q -2 8 -8 12" />
      {(orejasAtras
        ? [
            [200, 120, -60],
            [228, 112, -50],
          ]
        : [
            [204, 112, -10],
            [240, 106, 15],
          ]
      ).map(([x, y, giro]) => (
        <g key={x} transform={`rotate(${giro} ${x} ${y})`}>
          <ellipse cx={x} cy={y} rx={10} ry={12} className="f-pelaje" />
          <ellipse cx={x} cy={y + 1} rx={4.5} ry={6} className="f-piel sin-borde" />
        </g>
      ))}
      <path
        className="f-pelaje-cara"
        d="M 192 150 C 190 126 206 112 228 112 C 250 112 266 126 266 148 C 266 170 252 186 230 186 C 208 186 192 172 192 150 Z"
      />
      <Ojos expresion={expresion} a={a} b={b} />
      {cejasDibujo && <path className={expresion === "furia" ? "ceja ceja--gruesa" : "ceja"} d={cejasDibujo} />}
      <Boca expresion={expresion} x={246} y={180} escala={1.1} />
      {colmillos && (
        <path className="f-blanco fino" d="M 236 181 L 239 190 L 242 182 Z M 252 180 L 255 189 L 258 179 Z" />
      )}
      {expresion === "grito" && (
        <path className="f-blanco fino" d="M 233 176 L 236 184 L 240 177 Z M 254 176 L 257 184 L 261 175 Z" />
      )}
      <ellipse cx={238} cy={166} rx={13} ry={10} className="f-blanco" />
      <ellipse cx={258} cy={163} rx={12} ry={10} className="f-blanco" />
      {[
        [232, 166],
        [238, 170],
        [244, 165],
        [256, 168],
        [262, 164],
      ].map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r={1.4} className="f-tinta sin-borde" />
      ))}
      <path className="f-cuero-osc" d="M 239 150 C 239 141 265 139 267 148 C 269 157 259 163 252 163 C 245 163 239 157 239 150 Z" />
      <ellipse cx={258} cy={146} rx={4} ry={2.4} className="f-blanco sin-borde" />
      {furia && (
        <>
          <Humo x={196} y={96} retraso={0} giro={-25} />
          <Humo x={262} y={92} retraso={0.5} giro={20} />
        </>
      )}
      {cansado && (
        <>
          <Gota x={302} y={120} giro={35} retraso={0} />
          <Gota x={306} y={148} giro={60} retraso={0.3} />
          <Gota x={150} y={150} giro={-40} retraso={0.6} />
        </>
      )}
    </Pivote>
  );
}

export function Leon(estado: EstadoDePersonaje): JSX.Element {
  const expresion = expresionDe(estado);
  return (
    <Lienzo clases={clasesDe("leon", estado)}>
      <Sombra x={150} ancho={96} />
      <Pivote x={PIES.x} y={PIES.y} clase="personaje__golpe">
        <Pivote x={PIES.x} y={PIES.y} clase="mueve personaje__figura">
          <TorsoDeLeon>
            <Pivote x={LEON_COLA.x} y={LEON_COLA.y} clase="mueve leon__cola">
              <Tubos trazos={["M 74 198 C 44 196 34 172 42 152 C 48 138 42 126 32 128"]} ancho={9} color="pelaje" />
              <path
                className="f-cuero-osc"
                d="M 34 130 C 20 124 18 108 30 106 C 28 96 44 94 46 106 C 54 104 56 118 46 124 C 42 130 38 132 34 130 Z"
              />
            </Pivote>
          </TorsoDeLeon>
          <Pivote x={122} y={228} clase="mueve leon__trasera">
            <path
              className="f-pelaje-osc"
              d="M 108 222 C 110 210 134 208 140 222 C 144 236 136 250 136 274 L 116 274 C 116 256 106 240 108 222 Z"
            />
            <Pivote x={128} y={272} clase="mueve leon__pie">
              <Zarpa x={128} y={280} ancho={19} clase="f-pelaje-osc" />
            </Pivote>
          </Pivote>
          <TorsoDeLeon>
            <Pivote x={LEON_HOMBRO_LEJOS.x} y={LEON_HOMBRO_LEJOS.y} clase="mueve leon__pata-lejos">
              <path
                className="f-pelaje-osc"
                d="M 190 198 C 191 186 221 186 220 200 C 220 220 212 234 212 250 C 212 260 216 266 218 274 L 196 274 C 197 264 198 256 196 248 C 193 232 190 220 190 198 Z"
              />
              <Pivote x={207} y={272} clase="mueve leon__mano-lejos">
                <Zarpa x={210} y={280} ancho={19} clase="f-pelaje-osc" />
              </Pivote>
            </Pivote>
            <Forma
              d="M 62 204 C 58 176 82 160 114 162 C 138 164 154 158 176 152 C 204 146 222 168 220 198 C 218 224 204 240 184 243 C 164 246 150 236 132 238 C 112 240 96 247 82 238 C 68 230 64 218 62 204 Z"
              clase="f-pelaje"
            >
              <path
                className="f-amarillo sin-borde"
                d="M 96 240 C 110 236 120 232 134 233 C 152 232 166 241 184 238 C 198 236 208 228 214 218 C 210 232 198 241 184 243 C 164 246 150 236 132 238 C 116 240 104 244 96 240 Z"
              />
              <path
                className="f-pelaje-osc sin-borde"
                d="M 62 204 C 58 176 82 160 114 162 C 92 168 76 182 76 204 C 76 220 84 232 94 241 C 88 242 84 240 82 238 C 68 230 64 218 62 204 Z"
              />
            </Forma>
            <path className="fino" d="M 140 176 q 8 4 16 0 M 150 190 q 8 4 16 0" />
          </TorsoDeLeon>
          <Pivote x={100} y={224} clase="mueve leon__trasera">
            <path
              className="f-pelaje"
              d="M 66 206 C 62 178 90 166 114 174 C 136 182 140 210 130 230 C 125 240 122 254 120 274 L 92 274 C 92 258 94 248 90 240 C 74 234 68 222 66 206 Z"
            />
            <path className="fino" d="M 80 194 C 90 182 108 182 118 192" />
            <Pivote x={106} y={272} clase="mueve leon__pie">
              <Zarpa x={104} y={280} ancho={23} clase="f-pelaje" />
            </Pivote>
          </Pivote>
          <TorsoDeLeon>
            <Pivote x={LEON_HOMBRO.x} y={LEON_HOMBRO.y} clase="mueve leon__pata">
              <path
                className="f-pelaje"
                d="M 172 200 C 170 182 210 180 210 200 C 212 222 202 236 202 250 C 202 260 206 266 206 274 L 178 274 C 180 266 181 258 179 250 C 175 234 172 220 172 200 Z"
              />
              <Pivote x={192} y={272} clase="mueve leon__mano">
                <Zarpa x={196} y={280} ancho={23} clase="f-pelaje" garras />
              </Pivote>
            </Pivote>
            <g className="leon__zarpazo">
              <path className="zarpazo" d="M 270 184 Q 288 212 274 246 M 284 190 Q 300 216 288 248 M 256 192 Q 272 216 262 242" />
            </g>
            <CabezaDeLeon expresion={expresion} furia={estado.furia} cansado={estado.cansado} />
          </TorsoDeLeon>
        </Pivote>
      </Pivote>
      {estado.golpeado && !estado.ko && <Impacto x={282} y={130} />}
      {estado.ko && <Estrellas x={240} y={128} />}
    </Lienzo>
  );
}
