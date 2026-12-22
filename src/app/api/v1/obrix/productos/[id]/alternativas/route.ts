import type { NextRequest } from "next/server";
import * as api from "@/lib/obrix/servidor/api";
import { lecturaPublica, respuestaInvalida } from "@/lib/obrix/servidor/lectura";
import { idProductoSchema } from "@/lib/validators/obrix";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, { params }: Context) {
  const id = idProductoSchema.safeParse((await params).id);
  if (!id.success) return respuestaInvalida([{ path: "id", message: "Id inválido" }]);
  return lecturaPublica(() => api.obtenerAlternativas(id.data));
}
