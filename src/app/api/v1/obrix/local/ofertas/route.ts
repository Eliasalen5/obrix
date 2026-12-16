import type { NextRequest } from "next/server";
import * as api from "@/lib/obrix/servidor/api";
import { localEscribir, localLeer } from "@/lib/obrix/servidor/rutasLocal";
import { crearOfertaSchema } from "@/lib/validators/obrix";

export const dynamic = "force-dynamic";

/** Mis productos: las ofertas del local con su producto y si esperan revisión. */
export async function GET(request: NextRequest) {
  return localLeer(request, ({ localId }) => api.ofertasDelLocal(localId));
}

/** Vender un producto que ya existe en el catálogo. */
export async function POST(request: NextRequest) {
  return localEscribir(request, crearOfertaSchema, ({ productoId, oferta }, { localId }) => api.crearOferta(localId, productoId, oferta), 201);
}
