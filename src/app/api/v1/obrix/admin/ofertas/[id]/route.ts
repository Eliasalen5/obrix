import type { NextRequest } from "next/server";
import * as api from "@/lib/obrix/servidor/api";
import { adminEscribir, idDeLaRuta, idInvalido } from "@/lib/obrix/servidor/rutasAdmin";
import { ofertaAdminCambiosSchema } from "@/lib/validators/obrix";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

/** El admin corrige una oferta de cualquier local (por ejemplo un precio que la Consola marcó) y puede reasignarla a otro producto del catálogo. */
export async function PUT(request: NextRequest, { params }: Context) {
  const id = await idDeLaRuta(params);
  if (id === null) return idInvalido();
  return adminEscribir(request, ofertaAdminCambiosSchema, (cambios) => api.actualizarOferta(id, cambios));
}
