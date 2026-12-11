import { CabeceraDeAdmin } from "@/interfaz/cabecera";
import { exigirAdmin } from "@/servidor/paginas";

/** Las páginas del panel piden haber entrado con la contraseña de admin. */
export default async function PaginasDeAdmin({ children }: LayoutProps<"/admin">) {
  await exigirAdmin();
  return (
    <>
      <CabeceraDeAdmin />
      {children}
    </>
  );
}
