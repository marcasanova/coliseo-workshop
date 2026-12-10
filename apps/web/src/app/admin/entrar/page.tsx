import { redirect } from "next/navigation";
import { EntradaDeAdmin } from "@/interfaz/entrada-de-admin";
import { sesionDeLaPagina } from "@/servidor/paginas";

/** Entrada de los profes. Quien ya ha entrado como admin va directo al panel. */
export default async function Pagina() {
  if ((await sesionDeLaPagina())?.tipo === "admin") {
    redirect("/admin");
  }
  return <EntradaDeAdmin />;
}
