import type { NextRequest } from "next/server";
import * as api from "@/lib/obrix/servidor/api";
import { idDeLaRuta, idInvalido } from "@/lib/obrix/servidor/rutasAdmin";
import { ofertaDelLocal } from "@/lib/obrix/servidor/importar";
import { localBorrar, localEscribir } from "@/lib/obrix/servidor/rutasLocal";
import { ofertaAdminCambiosSchema } from "@/lib/validators/obrix";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

// La oferta tiene que ser del local de la sesión: con otro id, "la oferta ya no existe".
export async function PUT(request: NextRequest, { params }: Context) {
  const id = await idDeLaRuta(params);
  if (id === null) return idInvalido();
  return localEscribir(request, ofertaAdminCambiosSchema, (cambios, { localId }) => {
    ofertaDelLocal(localId, id);
    return api.actualizarOferta(id, cambios, { soloAprobados: true });
  });
}

export async function DELETE(request: NextRequest, { params }: Context) {
  const id = await idDeLaRuta(params);
  if (id === null) return idInvalido();
  return localBorrar(request, async ({ localId }) => {
    ofertaDelLocal(localId, id);
    await api.eliminarOferta(id);
  });
}
