import type { NextRequest } from "next/server";
import * as api from "@/lib/obrix/servidor/api";
import { adminBorrar, adminEscribir, adminLeer, idDeLaRuta, idInvalido } from "@/lib/obrix/servidor/rutasAdmin";
import { marcaSchema } from "@/lib/validators/obrix";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function PUT(request: NextRequest, { params }: Context) {
  const id = await idDeLaRuta(params);
  if (id === null) return idInvalido();
  return adminEscribir(request, marcaSchema, (datos) => api.guardarMarca(id, datos.nombre, datos.alias));
}

export async function DELETE(_request: NextRequest, { params }: Context) {
  const id = await idDeLaRuta(params);
  if (id === null) return idInvalido();
  return adminBorrar(() => api.eliminarMarca(id));
}
