import { describe, expect, it } from "vitest";
import {
  ACCIONES,
  botFacil,
  botMedio,
  crearAzar,
  leon,
  personalidad,
  PERSONALIDADES,
  simularCombate,
  type Accion,
  type Decisor,
  type VistaTurno,
} from "../src/index";
import { accionDe, azarFijo, gladiador, leonDePrueba, vista } from "./ayudas";

/** Azar con el que nunca salta el ruido (`ocurre` siempre da falso). */
const sinRuido = () => azarFijo(0.99);

/** La acción que elige un decisor en una situación, sin ruido. */
function decide(decisor: Decisor, situacion: VistaTurno): Accion {
  return accionDe(decisor(situacion, sinRuido()));
}

/** Cuántas veces de `veces` el decisor NO hace la acción esperada, con azar de verdad. */
function desviaciones(decisor: Decisor, situacion: VistaTurno, esperada: Accion, veces = 6000) {
  const azar = crearAzar(123);
  let distintas = 0;
  for (let i = 0; i < veces; i++) {
    if (accionDe(decisor(situacion, azar)) !== esperada) distintas++;
  }
  return distintas / veces;
}

describe("león (docs/logica-del-juego.md §6)", () => {
  it("sigue el ciclo Atacar → Atacar → Fuerte", () => {
    const acciones = [1, 2, 3, 4, 5, 6, 7].map((turno) => decide(leon(), vista({ turno })));
    expect(acciones).toEqual(["atacar", "atacar", "fuerte", "atacar", "atacar", "fuerte", "atacar"]);
  });

  it("devuelve toda la probabilidad en una acción", () => {
    expect(leon()(vista({ turno: 3 }), sinRuido())).toEqual({ atacar: 0, fuerte: 1, defender: 0 });
  });

  it("tiene un 15 % de ruido: una acción al azar en lugar de la del ciclo", () => {
    // El ruido elige entre 3 acciones, así que 1 de cada 3 veces coincide con la del ciclo: 15 % × 2/3 = 10 %.
    const tasa = desviaciones(leon(), vista({ turno: 1 }), "atacar");
    expect(tasa).toBeGreaterThan(0.08);
    expect(tasa).toBeLessThan(0.12);
  });

  it("respeta la fatiga: no repite el Fuerte aunque le toque", () => {
    expect(decide(leon(), vista({ turno: 3, yo: { ultimas: ["fuerte", "atacar"] } }))).toBe("atacar");
  });

  it("en un combate nunca pide una acción prohibida", () => {
    for (let semilla = 1; semilla <= 30; semilla++) {
      const registro = simularCombate(gladiador(), leonDePrueba(leon()), { semilla });
      for (const turno of registro.turnos) {
        expect(turno.b.probabilidades[turno.b.accion]).toBe(1);
      }
    }
  });
});

describe("personalidades (docs/dataset.md §4)", () => {
  it("son cinco", () => {
    expect(PERSONALIDADES).toEqual(["agresivo", "bruto", "prudente", "calculador", "imprevisible"]);
  });

  describe("agresivo", () => {
    const agresivo = personalidad("agresivo");

    it("ataca casi siempre", () => {
      expect(decide(agresivo, vista())).toBe("atacar");
      expect(decide(agresivo, vista({ turno: 9, yo: { ultimas: ["atacar", "atacar", "atacar"] } }))).toBe(
        "atacar",
      );
      expect(decide(agresivo, vista({ yo: { vidaPct: 10 } }))).toBe("atacar");
    });

    it("usa el Fuerte cuando el rival tiene menos del 30 % de vida", () => {
      expect(decide(agresivo, vista({ rival: { vidaPct: 29 } }))).toBe("fuerte");
      expect(decide(agresivo, vista({ rival: { vidaPct: 30 } }))).toBe("atacar");
    });

    it("si acaba de usar el Fuerte, ataca", () => {
      expect(decide(agresivo, vista({ rival: { vidaPct: 10 }, yo: { ultimas: ["fuerte"] } }))).toBe(
        "atacar",
      );
    });
  });

  describe("bruto", () => {
    const bruto = personalidad("bruto");

    it("alterna Fuerte y Atacar, empezando por el Fuerte", () => {
      expect(decide(bruto, vista())).toBe("fuerte");
      expect(decide(bruto, vista({ yo: { ultimas: ["fuerte"] } }))).toBe("atacar");
      expect(decide(bruto, vista({ yo: { ultimas: ["atacar", "fuerte"] } }))).toBe("fuerte");
    });

    it("después de defender (por el ruido) vuelve con Atacar", () => {
      expect(decide(bruto, vista({ yo: { ultimas: ["defender", "fuerte"] } }))).toBe("atacar");
    });

    it("con poca vida, Fuerte siempre que puede", () => {
      expect(decide(bruto, vista({ yo: { vidaPct: 29, ultimas: ["defender", "fuerte"] } }))).toBe("fuerte");
      expect(decide(bruto, vista({ yo: { vidaPct: 29, ultimas: ["fuerte"] } }))).toBe("atacar");
    });
  });

  describe("prudente", () => {
    const prudente = personalidad("prudente");

    it("con vida de sobra y sin recibir un Fuerte, ataca", () => {
      expect(decide(prudente, vista())).toBe("atacar");
      expect(decide(prudente, vista({ rival: { ultimas: ["atacar"] } }))).toBe("atacar");
      expect(decide(prudente, vista({ yo: { vidaPct: 50 } }))).toBe("atacar");
    });

    it("defiende con menos del 50 % de vida", () => {
      expect(decide(prudente, vista({ yo: { vidaPct: 49 } }))).toBe("defender");
      expect(decide(prudente, vista({ yo: { vidaPct: 49, ultimas: ["defender", "atacar"] } }))).toBe(
        "defender",
      );
    });

    it("defiende tras recibir un Fuerte", () => {
      expect(decide(prudente, vista({ rival: { ultimas: ["fuerte", "atacar"] } }))).toBe("defender");
      expect(decide(prudente, vista({ rival: { ultimas: ["atacar", "fuerte"] } }))).toBe("atacar");
    });

    it("ataca después de defender dos veces", () => {
      expect(decide(prudente, vista({ yo: { vidaPct: 20, ultimas: ["defender", "defender"] } }))).toBe(
        "atacar",
      );
    });
  });

  describe("calculador", () => {
    const calculador = personalidad("calculador");

    it("en el primer turno ataca", () => {
      expect(decide(calculador, vista())).toBe("atacar");
    });

    it("repite la acción que le funcionó el turno anterior", () => {
      const gano = vista({ yo: { ultimas: ["atacar"] }, rival: { ultimas: ["fuerte"] } });
      expect(decide(calculador, gano)).toBe("atacar");
      const bloqueo = vista({ yo: { ultimas: ["defender"] }, rival: { ultimas: ["atacar"] } });
      expect(decide(calculador, bloqueo)).toBe("defender");
    });

    it("si perdió, juega lo que contrarresta la última acción del rival", () => {
      const perdio = vista({ yo: { ultimas: ["atacar"] }, rival: { ultimas: ["defender"] } });
      expect(decide(calculador, perdio)).toBe("fuerte");
      const leCortaron = vista({ yo: { ultimas: ["fuerte"] }, rival: { ultimas: ["atacar"] } });
      expect(decide(calculador, leCortaron)).toBe("defender");
    });

    it("si empató, también contrarresta la última acción del rival", () => {
      const empate = vista({ yo: { ultimas: ["atacar"] }, rival: { ultimas: ["atacar"] } });
      expect(decide(calculador, empate)).toBe("defender");
    });

    it("si no puede repetir por fatiga, contrarresta; y si tampoco puede, ataca", () => {
      // Le funcionó el Fuerte, pero no se puede repetir, y contra Defender tocaría otro Fuerte.
      const rompio = vista({ yo: { ultimas: ["fuerte"] }, rival: { ultimas: ["defender"] } });
      expect(decide(calculador, rompio)).toBe("atacar");
      // Le funcionó Defender dos veces: la tercera está prohibida.
      const dosBloqueos = vista({
        yo: { ultimas: ["defender", "defender"] },
        rival: { ultimas: ["atacar", "atacar"] },
      });
      expect(decide(calculador, dosBloqueos)).toBe("atacar");
    });
  });

  describe("imprevisible", () => {
    const imprevisible = personalidad("imprevisible");

    it("elige casi al azar entre las tres acciones", () => {
      const azar = crearAzar(5);
      const cuenta = { atacar: 0, fuerte: 0, defender: 0 };
      for (let i = 0; i < 6000; i++) cuenta[accionDe(imprevisible(vista(), azar))]++;
      for (const accion of ACCIONES) {
        expect(cuenta[accion] / 6000, accion).toBeGreaterThan(0.3);
        expect(cuenta[accion] / 6000, accion).toBeLessThan(0.37);
      }
    });

    it("nunca elige una acción prohibida", () => {
      const azar = crearAzar(6);
      for (let i = 0; i < 500; i++) {
        expect(accionDe(imprevisible(vista({ yo: { ultimas: ["fuerte"] } }), azar))).not.toBe("fuerte");
        expect(
          accionDe(imprevisible(vista({ yo: { ultimas: ["defender", "defender"] } }), azar)),
        ).not.toBe("defender");
      }
    });
  });

  describe("ruido", () => {
    it("el 25 % de las decisiones se sustituye por una acción al azar", () => {
      // 1 de cada 3 veces el azar coincide con la acción del patrón: 25 % × 2/3 ≈ 16,7 %.
      const tasa = desviaciones(personalidad("agresivo"), vista(), "atacar");
      expect(tasa).toBeGreaterThan(0.14);
      expect(tasa).toBeLessThan(0.19);
    });

    it("se puede cambiar o quitar", () => {
      expect(desviaciones(personalidad("agresivo", { ruido: 0 }), vista(), "atacar")).toBe(0);
      const mucho = desviaciones(personalidad("agresivo", { ruido: 1 }), vista(), "atacar");
      expect(mucho).toBeGreaterThan(0.6);
    });

    it("el ruido también respeta la fatiga", () => {
      const azar = crearAzar(7);
      const ruidoso = personalidad("bruto", { ruido: 1 });
      for (let i = 0; i < 500; i++) {
        expect(accionDe(ruidoso(vista({ yo: { ultimas: ["fuerte"] } }), azar))).not.toBe("fuerte");
      }
    });
  });

  it("todas devuelven toda la probabilidad en una acción permitida, en combates reales", () => {
    let semilla = 0;
    for (const tipoA of PERSONALIDADES) {
      for (const tipoB of PERSONALIDADES) {
        const registro = simularCombate(
          gladiador({ decisor: personalidad(tipoA) }),
          gladiador({ arma: "hacha", armadura: "ligera", decisor: personalidad(tipoB) }),
          { semilla: semilla++ },
        );
        for (const turno of registro.turnos) {
          expect(turno.a.probabilidades[turno.a.accion], `${tipoA} turno ${turno.turno}`).toBe(1);
          expect(turno.b.probabilidades[turno.b.accion], `${tipoB} turno ${turno.turno}`).toBe(1);
        }
      }
    }
  });
});

describe("bots de sparring (docs/motor.md §5)", () => {
  it("botFacil es el Agresivo sin ruido: muy predecible", () => {
    expect(desviaciones(botFacil(), vista(), "atacar")).toBe(0);
    expect(desviaciones(botFacil(), vista({ rival: { vidaPct: 20 } }), "fuerte")).toBe(0);
  });

  it("botMedio es el Calculador con ruido", () => {
    const perdio = vista({ yo: { ultimas: ["atacar"] }, rival: { ultimas: ["defender"] } });
    expect(decide(botMedio(), perdio)).toBe("fuerte");
    const tasa = desviaciones(botMedio(), perdio, "fuerte");
    expect(tasa).toBeGreaterThan(0.14);
    expect(tasa).toBeLessThan(0.19);
  });

  it("el bot fácil pierde contra quien le lee el patrón", () => {
    // Contra alguien que siempre ataca, lo mejor es defender y contraatacar.
    const listo: Decisor = (v) =>
      v.yo.ultimas[0] === "defender" && v.yo.ultimas[1] === "defender"
        ? { atacar: 1, fuerte: 0, defender: 0 }
        : { atacar: 0, fuerte: 0, defender: 1 };
    let victorias = 0;
    for (let semilla = 1; semilla <= 20; semilla++) {
      const registro = simularCombate(
        gladiador({ arma: "tridente", armadura: "pesada", decisor: listo }),
        gladiador({ arma: "lanza", armadura: "ligera", decisor: botFacil() }),
        { semilla },
      );
      if (registro.resultado === "a") victorias++;
    }
    expect(victorias).toBeGreaterThanOrEqual(18);
  });
});
