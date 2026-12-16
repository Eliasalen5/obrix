import type { NextRequest } from "next/server";
import * as api from "@/lib/obrix/servidor/api";
import { localEscribir } from "@/lib/obrix/servidor/rutasLocal";
import { ubicacionSchema } from "@/lib/validators/obrix";

export const dynamic = "force-dynamic";

/** Dónde queda el local, para calcular la distancia al cliente en la Consola. Latitud y longitud, o ninguna. */
export async function PUT(request: NextRequest) {
  return localEscribir(request, ubicacionSchema, ({ lat, lng }, { localId }) => api.guardarUbicacionLocal(localId, lat, lng));
}
