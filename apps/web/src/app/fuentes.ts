import localFont from "next/font/local";

/*
 * Las dos letras del cómic, servidas desde la propia web (sin pedir nada a otros servidores).
 * Los archivos son los de @fontsource; Next los publica con un nombre con hash (caché larga) y
 * precarga los que pintan la primera pantalla: el rótulo y el texto en negrita.
 * Cada familia se declara en varias llamadas con el mismo nombre para poder precargar solo
 * una parte. El subconjunto latino ya trae todo el castellano; el extendido solo se descarga
 * si un nombre lleva una letra que no está en el latino.
 * Next exige que los valores vayan escritos tal cual (sin constantes).
 */

export const rotulos = localFont({
  src: "../../node_modules/@fontsource/luckiest-guy/files/luckiest-guy-latin-400-normal.woff2",
  weight: "400",
  variable: "--fuente-rotulos",
  declarations: [
    { prop: "font-family", value: "Luckiest Guy" },
    {
      prop: "unicode-range",
      value:
        "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD",
    },
  ],
});

export const rotulosExtendidos = localFont({
  src: "../../node_modules/@fontsource/luckiest-guy/files/luckiest-guy-latin-ext-400-normal.woff2",
  weight: "400",
  preload: false,
  adjustFontFallback: false,
  declarations: [
    { prop: "font-family", value: "Luckiest Guy" },
    {
      prop: "unicode-range",
      value:
        "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF",
    },
  ],
});

export const texto = localFont({
  src: "../../node_modules/@fontsource/comic-neue/files/comic-neue-latin-700-normal.woff2",
  weight: "700",
  variable: "--fuente-texto",
  declarations: [{ prop: "font-family", value: "Comic Neue" }],
});

export const textoFino = localFont({
  src: "../../node_modules/@fontsource/comic-neue/files/comic-neue-latin-400-normal.woff2",
  weight: "400",
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: "font-family", value: "Comic Neue" }],
});
