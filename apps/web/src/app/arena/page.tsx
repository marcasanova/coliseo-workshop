import { Arena } from "@/interfaz/arena";
import { exigirAdmin } from "@/servidor/paginas";

/** La arena: la pantalla del proyector. Pide la sesión de admin. */
export default async function Pagina() {
  await exigirAdmin();
  return <Arena />;
}
