import type { NextRequest } from "next/server";
import * as api from "@/lib/obrix/servidor/api";
import { adminEscribir, idDeLaRuta, idInvalido } from "@/lib/obrix/servidor/rutasAdmin";
import { avisosSchema } from "@/lib/validators/obrix";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

/** Da por buenos los avisos de una oferta (precio, tamaño o nombre revisados a mano). */
export async function POST(request: NextRequest, { params }: Context) {
  const id = await idDeLaRuta(params);
  if (id === null) return idInvalido();
  return adminEscribir(request, avisosSchema, ({ textos }) => api.aceptarAvisos(id, textos));
}
