import type { NextRequest } from "next/server";
import * as api from "@/lib/obrix/servidor/api";
import { adminEscribir, adminLeer } from "@/lib/obrix/servidor/rutasAdmin";
import { marcaSchema } from "@/lib/validators/obrix";

export const dynamic = "force-dynamic";

export async function GET() {
  return adminLeer(() => api.obtenerMarcas());
}

export async function POST(request: NextRequest) {
  return adminEscribir(request, marcaSchema, (datos) => api.guardarMarca(null, datos.nombre, datos.alias), 201);
}
