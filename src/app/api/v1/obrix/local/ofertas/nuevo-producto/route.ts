import type { NextRequest } from "next/server";
import * as api from "@/lib/obrix/servidor/api";
import { localEscribir } from "@/lib/obrix/servidor/rutasLocal";
import { crearProductoYOfertaSchema } from "@/lib/validators/obrix";

export const dynamic = "force-dynamic";

/** El producto no está en el catálogo: se crea provisorio y va a la cola de revisión. */
export async function POST(request: NextRequest) {
  return localEscribir(
    request,
    crearProductoYOfertaSchema,
    ({ producto, oferta }, { localId }) => api.crearProductoYOferta(localId, producto, oferta),
    201,
  );
}
