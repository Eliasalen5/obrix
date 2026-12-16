import type { NextRequest } from "next/server";
import * as api from "@/lib/obrix/servidor/api";
import { importarArchivo } from "@/lib/obrix/servidor/importar";
import { localEscribir, localLeer } from "@/lib/obrix/servidor/rutasLocal";
import { importacionSchema } from "@/lib/validators/obrix";

export const dynamic = "force-dynamic";

export const maxDuration = 60;

/** Historial de importaciones del local. */
export async function GET(request: NextRequest) {
  return localLeer(request, ({ localId }) => api.obtenerImportaciones(localId));
}

/** Importa un archivo ya leído en el navegador. Las filas se validan de nuevo acá. */
export async function POST(request: NextRequest) {
  return localEscribir(
    request,
    importacionSchema,
    ({ archivoNombre, mapeo, filas }, { localId }) => importarArchivo(localId, archivoNombre, mapeo, filas),
    201,
  );
}
