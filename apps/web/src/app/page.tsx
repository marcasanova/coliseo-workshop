import { redirect } from "next/navigation";
import { Entrada } from "@/interfaz/entrada";
import { equipoDeLaPagina } from "@/servidor/paginas";

/** Entrada de los equipos. Quien ya ha entrado va directo a su panel. */
export default async function Inicio() {
  if (await equipoDeLaPagina()) {
    redirect("/equipo");
  }
  return <Entrada />;
}
