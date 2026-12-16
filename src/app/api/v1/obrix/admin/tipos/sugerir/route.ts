import type { NextRequest } from "next/server";
import * as api from "@/lib/obrix/servidor/api";
import { adminLeer } from "@/lib/obrix/servidor/rutasAdmin";
import { jsonError, zodDetails } from "@/lib/api/http";
import { sugerirTipoQuerySchema } from "@/lib/validators/obrix";

export const dynamic = "force-dynamic";

/** El tipo que Obrix propone para un texto: /tipos/sugerir?texto=latex interior 20 l */
export async function GET(request: NextRequest) {
  const parsed = sugerirTipoQuerySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) return jsonError(400, "Datos inválidos", zodDetails(parsed.error));
  return adminLeer(() => api.sugerirTipo(parsed.data.texto));
}
