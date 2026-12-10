/**
 * Los 5 pasos del panel del equipo (docs/web.md §2): qué puede hacer ahora, qué tiene ya
 * hecho y qué le falta. Función pura: la página solo los pinta.
 */
import { BOTS, PUNTOS_EXTRA_POR_RONDA } from "@coliseo/motor";
import { NOMBRE_FASE, rondaDeFase, type Accion, type Fase } from "@/servidor/fases";

/** Lo que el panel sabe del equipo; sale de `GET /api/equipo`. */
export interface SituacionDelEquipo {
  fase: Fase;
  permisos: Record<Accion, boolean>;
  tieneModelo: boolean;
  tieneForja: boolean;
  /** Bots a los que ha vencido en el sparring. */
  medallas: number;
}

export interface Paso {
  numero: number;
  titulo: string;
  /** Página del paso. El del notebook no tiene: su botón lleva a Colab. */
  enlace: string | null;
  /** Se puede entrar ahora. */
  abierto: boolean;
  hecho: boolean;
  /** Qué hay que hacer o por qué está cerrado. */
  texto: string;
}

const ESPERA = "Espera a que los profes empiecen el entrenamiento.";

function textoDelTorneo(fase: Fase): string {
  if (fase === "preparacion" || fase === "entrenamiento") {
    return "El torneo empieza cuando los profes cierren el mercado.";
  }
  if (fase === "mercado_cerrado") {
    return "El mercado está cerrado. El torneo está a punto de empezar.";
  }
  if (fase === "premios") {
    return "El torneo ha terminado. Mira cómo ha quedado.";
  }
  if (rondaDeFase(fase) !== null) {
    return `Se está jugando: ${NOMBRE_FASE[fase]}. Mira cómo va tu gladiador.`;
  }
  return `Puntos extra: si te has clasificado, reparte tus ${PUNTOS_EXTRA_POR_RONDA} puntos.`;
}

export function pasosDelPanel(situacion: SituacionDelEquipo): Paso[] {
  const { fase, permisos, tieneModelo, tieneForja, medallas } = situacion;
  const antes = fase === "preparacion";
  /** El mercado ya se ha cerrado: el gladiador no se puede cambiar. */
  const cerrado = !antes && fase !== "entrenamiento";

  const notebook = antes
    ? ESPERA
    : cerrado
      ? "El mercado está cerrado: ya no se pueden enviar modelos."
      : "Abre el notebook en Colab, entrena un modelo y envíalo con tu código de equipo.";

  let modelos: string;
  if (antes) {
    modelos = ESPERA;
  } else if (cerrado) {
    modelos = tieneModelo
      ? "El mercado está cerrado: puedes ver tus modelos, pero no cambiarlos."
      : "No enviaste ningún modelo: tu gladiador juega el torneo con el modelo de reserva.";
  } else {
    modelos = tieneModelo
      ? "Mira tus modelos, ponles nombre y elige con cuál lucha tu gladiador."
      : "Todavía no has enviado ningún modelo. Aparecerán aquí cuando los envíes desde el notebook.";
  }

  let forja: string;
  if (antes) {
    forja = ESPERA;
  } else if (cerrado) {
    forja = tieneForja
      ? "El mercado está cerrado: puedes ver tu gladiador, pero no cambiarlo."
      : "No forjaste a tiempo: tu gladiador lleva el equipo por defecto.";
  } else {
    forja = tieneForja
      ? "Tu gladiador está forjado. Puedes cambiarlo hasta que se cierre el mercado."
      : "Elige arma y armadura, reparte tus puntos y ponle nombre a tu gladiador.";
  }

  let sparring: string;
  if (antes) {
    sparring = ESPERA;
  } else if (cerrado) {
    sparring = "El mercado está cerrado: ya no hay sparring.";
  } else if (!tieneModelo && !tieneForja) {
    sparring = "Para luchar necesitas un modelo y un gladiador forjado.";
  } else if (!tieneModelo) {
    sparring = "Para luchar te falta enviar un modelo desde el notebook.";
  } else if (!tieneForja) {
    sparring = "Para luchar te falta forjar tu gladiador.";
  } else if (medallas > 0) {
    sparring = `Llevas ${medallas} de ${BOTS.length} medallas.`;
  } else {
    sparring = "Prueba tu gladiador contra los bots y gana medallas.";
  }

  return [
    {
      numero: 1,
      titulo: "Abre el notebook",
      enlace: null,
      abierto: permisos.enviar_modelo,
      hecho: tieneModelo,
      texto: notebook,
    },
    {
      numero: 2,
      titulo: "Modelos",
      enlace: "/equipo/modelos",
      abierto: !antes,
      hecho: tieneModelo,
      texto: modelos,
    },
    {
      numero: 3,
      titulo: "Forja",
      enlace: "/equipo/forja",
      abierto: !antes,
      hecho: tieneForja,
      texto: forja,
    },
    {
      numero: 4,
      titulo: "Sparring",
      enlace: "/equipo/sparring",
      abierto: permisos.sparring && tieneModelo && tieneForja,
      hecho: medallas > 0,
      texto: sparring,
    },
    {
      numero: 5,
      titulo: "Torneo",
      enlace: "/equipo/torneo",
      abierto: cerrado,
      hecho: false,
      texto: textoDelTorneo(fase),
    },
  ];
}
