// @vitest-environment happy-dom
import { NOMBRES_ARMADURAS, NOMBRES_ARMAS } from "@coliseo/motor";
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Gladiador, Leon, type EstadoDePersonaje, type Pose } from "./gladiador";

const POSES: Pose[] = ["reposo", "atacar", "fuerte", "defender"];

const ESTADOS: [keyof EstadoDePersonaje, string][] = [
  ["ko", "personaje--ko"],
  ["golpeado", "personaje--golpeado"],
  ["furia", "personaje--furia"],
  ["cansado", "personaje--cansado"],
];

function svgDe(contenedor: HTMLElement): SVGSVGElement {
  const svgs = contenedor.querySelectorAll("svg");
  expect(svgs).toHaveLength(1);
  return svgs[0];
}

const clases = (svg: SVGSVGElement) => svg.getAttribute("class")?.split(" ") ?? [];

afterEach(() => {
  cleanup();
});

describe("Gladiador", () => {
  it.each(NOMBRES_ARMAS.flatMap((arma) => NOMBRES_ARMADURAS.map((armadura) => [arma, armadura] as const)))(
    "pinta %s con armadura %s",
    (arma, armadura) => {
      const { container } = render(<Gladiador arma={arma} armadura={armadura} color1="#c0392b" color2="#2e86de" />);

      const svg = svgDe(container);
      expect(clases(svg)).toEqual(expect.arrayContaining(["personaje", "gladiador", `gladiador--${arma}`, `gladiador--${armadura}`]));
      expect(svg.querySelectorAll("path").length).toBeGreaterThan(20);
    },
  );

  it("las 12 combinaciones dan dibujos distintos", () => {
    const dibujos = new Set(
      NOMBRES_ARMAS.flatMap((arma) =>
        NOMBRES_ARMADURAS.map((armadura) => {
          const { container } = render(<Gladiador arma={arma} armadura={armadura} color1="#c0392b" color2="#2e86de" />);
          const html = svgDe(container).innerHTML;
          cleanup();
          return html;
        }),
      ),
    );

    expect(dibujos.size).toBe(12);
  });

  it("es decorativo: aria-hidden, sin foco, sin texto y sin tamaño fijo", () => {
    const { container } = render(<Gladiador arma="espada" armadura="media" color1="#c0392b" color2="#2e86de" />);

    const svg = svgDe(container);
    expect(svg.getAttribute("aria-hidden")).toBe("true");
    expect(svg.getAttribute("focusable")).toBe("false");
    expect(svg.getAttribute("viewBox")).toBe("0 0 360 300");
    expect(svg.hasAttribute("width")).toBe(false);
    expect(svg.hasAttribute("height")).toBe(false);
    expect(svg.textContent).toBe("");
    expect(svg.querySelector("text, title")).toBeNull();
  });

  it("pone los colores del equipo como variables CSS", () => {
    const { container } = render(<Gladiador arma="lanza" armadura="pesada" color1="#123456" color2="#abcdef" />);

    const svg = svgDe(container);
    expect(svg.style.getPropertyValue("--color1")).toBe("#123456");
    expect(svg.style.getPropertyValue("--color2")).toBe("#abcdef");
  });

  it("en reposo por defecto, mirando a la derecha y sin estados", () => {
    const { container } = render(<Gladiador arma="hacha" armadura="ligera" color1="#c0392b" color2="#2e86de" />);

    const lista = clases(svgDe(container));
    expect(lista).toContain("personaje--reposo");
    for (const clase of ["personaje--izquierda", ...ESTADOS.map(([, c]) => c)]) {
      expect(lista).not.toContain(clase);
    }
  });

  it.each(POSES)("la pose %s pone su clase", (pose) => {
    const { container } = render(<Gladiador arma="tridente" armadura="media" color1="#c0392b" color2="#2e86de" pose={pose} />);

    expect(clases(svgDe(container))).toContain(`personaje--${pose}`);
  });

  it.each(ESTADOS)("el estado %s pone %s", (estado, clase) => {
    const { container } = render(
      <Gladiador arma="espada" armadura="pesada" color1="#c0392b" color2="#2e86de" {...{ [estado]: true }} />,
    );

    expect(clases(svgDe(container))).toContain(clase);
  });

  it("mirando a la izquierda pone personaje--izquierda y respeta className", () => {
    const { container } = render(
      <Gladiador arma="espada" armadura="media" color1="#c0392b" color2="#2e86de" mirando="izquierda" className="en-arena" />,
    );

    expect(clases(svgDe(container))).toEqual(expect.arrayContaining(["personaje--izquierda", "en-arena"]));
  });

  it("dos gladiadores en la misma página no repiten ningún id", () => {
    const { container } = render(
      <>
        <Gladiador arma="espada" armadura="media" color1="#c0392b" color2="#2e86de" pose="atacar" />
        <Gladiador arma="tridente" armadura="ligera" color1="#2e86de" color2="#f1c40f" mirando="izquierda" ko />
        <Leon pose="fuerte" furia />
      </>,
    );

    const ids = [...container.querySelectorAll("[id]")].map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("Leon", () => {
  it("pinta un svg decorativo con sus clases base", () => {
    const { container } = render(<Leon />);

    const svg = svgDe(container);
    expect(clases(svg)).toEqual(expect.arrayContaining(["personaje", "leon", "personaje--reposo"]));
    expect(svg.getAttribute("aria-hidden")).toBe("true");
    expect(svg.getAttribute("focusable")).toBe("false");
    expect(svg.getAttribute("viewBox")).toBe("0 0 360 300");
    expect(svg.textContent).toBe("");
  });

  it.each(POSES)("la pose %s pone su clase", (pose) => {
    const { container } = render(<Leon pose={pose} />);

    expect(clases(svgDe(container))).toContain(`personaje--${pose}`);
  });

  it.each(ESTADOS)("el estado %s pone %s", (estado, clase) => {
    const { container } = render(<Leon {...{ [estado]: true }} />);

    expect(clases(svgDe(container))).toContain(clase);
  });

  it("mirando a la izquierda pone personaje--izquierda", () => {
    const { container } = render(<Leon mirando="izquierda" />);

    expect(clases(svgDe(container))).toContain("personaje--izquierda");
  });
});
