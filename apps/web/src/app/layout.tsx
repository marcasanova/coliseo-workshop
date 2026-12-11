import type { Metadata } from "next";
import { rotulos, texto } from "./fuentes";
import "./globals.css";
import "./gladiador.css";

export const metadata: Metadata = {
  title: "Coliseo",
  description: "Entrena a tu gladiador y llévalo a la arena.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${rotulos.variable} ${texto.variable}`}>
      <body>{children}</body>
    </html>
  );
}
