import type { NextRequest } from "next/server";
import * as api from "@/lib/obrix/servidor/api";
import { localEscribir } from "@/lib/obrix/servidor/rutasLocal";
import { zonaLocalSchema } from "@/lib/validators/obrix";

export const dynamic = "force-dynamic";

/** Zona del local: la Consola solo lo recomienda a clientes de la misma zona. */
export async function PUT(request: NextRequest) {
  return localEscribir(request, zonaLocalSchema, ({ zona }, { localId }) => api.guardarZonaLocal(localId, zona));
}
