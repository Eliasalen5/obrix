import type { NextRequest } from "next/server";
import * as api from "@/lib/obrix/servidor/api";
import { adminEscribir } from "@/lib/obrix/servidor/rutasAdmin";
import { aceptarLoteSchema } from "@/lib/validators/obrix";

export const dynamic = "force-dynamic";

export const maxDuration = 60;

/** Acepta varias propuestas tal como vinieron; las que necesitan datos se saltean y se explica por qué. */
export async function POST(request: NextRequest) {
  return adminEscribir(request, aceptarLoteSchema, ({ ids }) => api.aceptarEnLote(ids));
}
