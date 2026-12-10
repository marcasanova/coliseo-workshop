import { describe, expect, it } from "vitest";
import { mensajeDeSparring } from "./sparring";

const resumen = { vidaFinal: 85, turnos: 24, aciertos: 12 };

describe("mensajeDeSparring", () => {
  it("victoria: dice la vida que queda y las jugadas acertadas", () => {
    expect(mensajeDeSparring({ ...resumen, resultado: "victoria" }, "Bot medio", false)).toBe(
      "🏆 ¡Victoria contra el Bot medio! Te quedan 85 de vida y tu modelo acertó 12 de 24 jugadas.",
    );
  });

  it("victoria con medalla nueva: lo celebra", () => {
    expect(mensajeDeSparring({ ...resumen, resultado: "victoria" }, "León", true)).toBe(
      "🏆 ¡Victoria contra el León! Te quedan 85 de vida y tu modelo acertó 12 de 24 jugadas. 🏅 ¡Medalla nueva!",
    );
  });

  it("derrota", () => {
    expect(mensajeDeSparring({ ...resumen, vidaFinal: 0, resultado: "derrota" }, "Bot difícil", false)).toBe(
      "💀 Derrota contra el Bot difícil: tu modelo acertó 12 de 24 jugadas.",
    );
  });

  it("empate", () => {
    expect(mensajeDeSparring({ ...resumen, resultado: "empate" }, "Bot fácil", false)).toBe(
      "🤝 Empate contra el Bot fácil: tu modelo acertó 12 de 24 jugadas.",
    );
  });

  it("una derrota nunca anuncia medalla", () => {
    expect(mensajeDeSparring({ ...resumen, resultado: "derrota" }, "León", true)).not.toContain("🏅");
  });
});
