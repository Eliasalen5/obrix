import type { NextRequest } from "next/server";
import * as api from "@/lib/obrix/servidor/api";
import { adminEscribir } from "@/lib/obrix/servidor/rutasAdmin";
import { jsonError } from "@/lib/api/http";
import { idTipoSchema, tipoCambiosSchema } from "@/lib/validators/obrix";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

/** Dónde cae el tipo en el árbol, si está en uso y lo que ya dice (atributos fijos). */
export async function PUT(request: NextRequest, { params }: Context) {
  const id = idTipoSchema.safeParse((await params).id);
  if (!id.success) return jsonError(400, "Datos inválidos", [{ path: "id", message: "Id de tipo inválido" }]);
  return adminEscribir(request, tipoCambiosSchema, (cambios) => api.guardarTipo(id.data, cambios));
}
