import { Panel } from "@/interfaz/panel";
import { urlDelNotebook } from "@/servidor/entorno";

/** Panel del equipo: los 5 pasos del taller. */
export default function PanelDeEquipo() {
  return <Panel notebookUrl={urlDelNotebook()} />;
}
