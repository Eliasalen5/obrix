import * as api from "@/lib/obrix/servidor/api";
import { lecturaPublica } from "@/lib/obrix/servidor/lectura";

export const dynamic = "force-dynamic";

/** Lo que la Consola necesita para calcular y recomendar: tipos, productos aprobados y ofertas vigentes. */
export async function GET() {
  return lecturaPublica(() => api.obtenerCatalogoConsola());
}
