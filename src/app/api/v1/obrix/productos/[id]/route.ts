import type { NextRequest } from "next/server";
import * as api from "@/lib/obrix/servidor/api";
import { lecturaPublica, respuestaInvalida } from "@/lib/obrix/servidor/lectura";
import { jsonError } from "@/lib/api/http";
import { idProductoSchema } from "@/lib/validators/obrix";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, { params }: Context) {
  const id = idProductoSchema.safeParse((await params).id);
  if (!id.success) return respuestaInvalida([{ path: "id", message: "Id inválido" }]);

  const respuesta = await lecturaPublica(() => api.obtenerFicha(id.data));
  // Una ficha inexistente es 404, no un 200 con null.
  if (respuesta.ok) {
    const cuerpo = (await respuesta.clone().json()) as { data: unknown };
    if (cuerpo.data === null) return jsonError(404, "El producto no existe");
  }
  return respuesta;
}
