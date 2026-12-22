import type { NextRequest } from "next/server";
import * as api from "@/lib/obrix/servidor/api";
import { lecturaPublica, respuestaInvalida } from "@/lib/obrix/servidor/lectura";
import { zodDetails } from "@/lib/api/http";
import { busquedaQuerySchema } from "@/lib/validators/obrix";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const parsed = busquedaQuerySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) return respuestaInvalida(zodDetails(parsed.error));
  return lecturaPublica(() => api.buscar(parsed.data));
}
