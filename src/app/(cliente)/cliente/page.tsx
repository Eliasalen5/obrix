import { redirect } from "next/navigation";

/** Lo del cliente está en el menú de la cuenta: no hay una pantalla de panel. */
export default function ClientePage() {
  redirect("/cliente/proyecto");
}
