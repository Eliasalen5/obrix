import type { NextRequest } from "next/server";
import * as api from "@/lib/obrix/servidor/api";
import { adminEscribir, adminLeer } from "@/lib/obrix/servidor/rutasAdmin";
import { jsonError, zodDetails } from "@/lib/api/http";
import { productoSchema, productosQuerySchema } from "@/lib/validators/obrix";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const parsed = productosQuerySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) return jsonError(400, "Datos inválidos", zodDetails(parsed.error));
  return adminLeer(() => api.listarProductos(parsed.data));
}

export async function POST(request: NextRequest) {
  return adminEscribir(request, productoSchema, (datos) => api.guardarProducto(null, datos), 201);
}
