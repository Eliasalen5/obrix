import type { NextRequest } from "next/server";
import * as api from "@/lib/obrix/servidor/api";
import { adminLeer } from "@/lib/obrix/servidor/rutasAdmin";
import { jsonError, zodDetails } from "@/lib/api/http";
import { sugerenciasQuerySchema } from "@/lib/validators/obrix";

export const dynamic = "force-dynamic";

/** Cola de revisión: ?estado=pendiente (por defecto) o revisadas. */
export async function GET(request: NextRequest) {
  const parsed = sugerenciasQuerySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) return jsonError(400, "Datos inválidos", zodDetails(parsed.error));
  return adminLeer(() => api.obtenerSugerencias(parsed.data.estado));
}
