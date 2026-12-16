import type { NextRequest } from "next/server";
import * as api from "@/lib/obrix/servidor/api";
import { adminBorrar, adminEscribir, adminLeer, idDeLaRuta, idInvalido } from "@/lib/obrix/servidor/rutasAdmin";
import { jsonError } from "@/lib/api/http";
import { productoSchema } from "@/lib/validators/obrix";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, { params }: Context) {
  const id = await idDeLaRuta(params);
  if (id === null) return idInvalido();
  const respuesta = await adminLeer(() => api.obtenerProducto(id));
  if (respuesta.ok && ((await respuesta.clone().json()) as { data: unknown }).data === null) {
    return jsonError(404, "El producto no existe");
  }
  return respuesta;
}

export async function PUT(request: NextRequest, { params }: Context) {
  const id = await idDeLaRuta(params);
  if (id === null) return idInvalido();
  return adminEscribir(request, productoSchema, (datos) => api.guardarProducto(id, datos));
}

export async function DELETE(_request: NextRequest, { params }: Context) {
  const id = await idDeLaRuta(params);
  if (id === null) return idInvalido();
  return adminBorrar(() => api.eliminarProducto(id));
}
