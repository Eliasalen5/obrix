import * as api from "@/lib/obrix/servidor/api";
import { adminLeer } from "@/lib/obrix/servidor/rutasAdmin";

export const dynamic = "force-dynamic";

/** Tipos de la Consola con su categoría y cuántos productos los usan. */
export async function GET() {
  return adminLeer(() => api.obtenerTipos());
}
