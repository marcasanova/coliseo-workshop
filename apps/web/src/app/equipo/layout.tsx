import { CabeceraDeEquipo } from "@/interfaz/cabecera";
import { exigirEquipo } from "@/servidor/paginas";

/** Todas las páginas de equipo piden haber entrado con el código. */
export default async function PaginasDeEquipo({ children }: LayoutProps<"/equipo">) {
  const equipo = await exigirEquipo();
  return (
    <>
      <CabeceraDeEquipo nombre={equipo.nombre} />
      {children}
    </>
  );
}
