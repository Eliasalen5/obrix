import type { NextRequest } from "next/server";
import * as api from "@/lib/obrix/servidor/api";
import { adminEscribir, adminLeer } from "@/lib/obrix/servidor/rutasAdmin";
import { categoriaSchema } from "@/lib/validators/obrix";

export const dynamic = "force-dynamic";

export async function GET() {
  return adminLeer(() => api.obtenerCategorias());
}

export async function POST(request: NextRequest) {
  return adminEscribir(request, categoriaSchema, (datos) => api.guardarCategoria(null, datos), 201);
}
