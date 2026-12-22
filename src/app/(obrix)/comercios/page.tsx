import { permanentRedirect } from "next/navigation";
import { RUTA_OFERTAS } from "@/lib/ofertas/url";

/** Los comercios y las ofertas están en una sola pantalla. */
export default function ComerciosPage() {
  permanentRedirect(RUTA_OFERTAS);
}
