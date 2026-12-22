import type { NextRequest } from "next/server";
import * as api from "@/lib/obrix/servidor/api";
import { adminEscribir } from "@/lib/obrix/servidor/rutasAdmin";
import { atributoSchema } from "@/lib/validators/obrix";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  return adminEscribir(request, atributoSchema, (datos) => api.guardarAtributo(null, datos), 201);
}
