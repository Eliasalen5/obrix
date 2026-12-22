import type { NextRequest } from "next/server";
import * as api from "@/lib/obrix/servidor/api";
import { lecturaPublica, respuestaInvalida } from "@/lib/obrix/servidor/lectura";
import { zodDetails } from "@/lib/api/http";
import { fichasQuerySchema } from "@/lib/validators/obrix";

export const dynamic = "force-dynamic";

/** Fichas de hasta 4 productos para el comparador: /fichas?ids=1,2,3 */
export async function GET(request: NextRequest) {
  const parsed = fichasQuerySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) return respuestaInvalida(zodDetails(parsed.error));
  return lecturaPublica(() => api.obtenerFichas(parsed.data.ids));
}
