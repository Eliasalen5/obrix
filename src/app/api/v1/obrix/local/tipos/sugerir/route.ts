import type { NextRequest } from "next/server";
import * as api from "@/lib/obrix/servidor/api";
import { jsonError, zodDetails } from "@/lib/api/http";
import { localLeer } from "@/lib/obrix/servidor/rutasLocal";
import { sugerirTipoQuerySchema } from "@/lib/validators/obrix";

export const dynamic = "force-dynamic";

/** El tipo de la Consola que Obrix propone para un nombre (botón «Proponer» del formulario del comercio). */
export async function GET(request: NextRequest) {
  const parsed = sugerirTipoQuerySchema.safeParse({ texto: request.nextUrl.searchParams.get("texto") ?? "" });
  if (!parsed.success) return jsonError(400, "Datos inválidos", zodDetails(parsed.error));
  return localLeer(request, () => api.sugerirTipo(parsed.data.texto));
}
