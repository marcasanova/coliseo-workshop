import type { Metadata } from "next";
// Las dos letras del cómic, servidas desde la propia web (sin pedir nada a otros servidores).
import "@fontsource/luckiest-guy/latin-400.css";
import "@fontsource/luckiest-guy/latin-ext-400.css";
import "@fontsource/comic-neue/latin-400.css";
import "@fontsource/comic-neue/latin-700.css";
import "./globals.css";
import "./gladiador.css";

export const metadata: Metadata = {
  title: "Coliseo",
  description: "Entrena a tu gladiador y llévalo a la arena.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
