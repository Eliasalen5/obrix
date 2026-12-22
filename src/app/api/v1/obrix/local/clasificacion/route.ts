import type { NextRequest } from "next/server";
import * as api from "@/lib/obrix/servidor/api";
import { jsonError, zodDetails } from "@/lib/api/http";
import { localLeer } from "@/lib/obrix/servidor/rutasLocal";
import { textoQuerySchema } from "@/lib/validators/obrix";

export const dynamic = "force-dynamic";

/** Lo que el sistema propone para un nombre nuevo: categoría, marca, atributos, contenido y tipo. */
export async function GET(request: NextRequest) {
  const parsed = textoQuerySchema.safeParse({ texto: request.nextUrl.searchParams.get("texto") ?? "" });
  if (!parsed.success) return jsonError(400, "Datos inválidos", zodDetails(parsed.error));
  return localLeer(request, ({ localId }) => api.sugerirClasificacion(localId, parsed.data.texto));
}
