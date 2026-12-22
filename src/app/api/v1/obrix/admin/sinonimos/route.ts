import type { NextRequest } from "next/server";
import * as api from "@/lib/obrix/servidor/api";
import { adminEscribir, adminLeer } from "@/lib/obrix/servidor/rutasAdmin";
import { sinonimoSchema } from "@/lib/validators/obrix";

export const dynamic = "force-dynamic";

export async function GET() {
  return adminLeer(() => api.obtenerSinonimos());
}

export async function POST(request: NextRequest) {
  return adminEscribir(request, sinonimoSchema, (datos) => api.guardarSinonimo(null, datos), 201);
}
