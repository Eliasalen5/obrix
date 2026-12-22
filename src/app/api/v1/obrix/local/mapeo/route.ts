import type { NextRequest } from "next/server";
import * as api from "@/lib/obrix/servidor/api";
import { localEscribir } from "@/lib/obrix/servidor/rutasLocal";
import { mapeoSchema } from "@/lib/validators/obrix";

export const dynamic = "force-dynamic";

/** Guarda a qué columna del archivo corresponde cada dato, para la próxima importación. */
export async function PUT(request: NextRequest) {
  return localEscribir(request, mapeoSchema, async (mapeo, { localId }) => {
    await api.guardarMapeo(localId, mapeo);
    return mapeo;
  });
}
