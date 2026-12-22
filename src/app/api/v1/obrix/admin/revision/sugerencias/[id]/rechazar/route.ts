import type { NextRequest } from "next/server";
import * as api from "@/lib/obrix/servidor/api";
import { adminBorrar, idDeLaRuta, idInvalido } from "@/lib/obrix/servidor/rutasAdmin";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function POST(_request: NextRequest, { params }: Context) {
  const id = await idDeLaRuta(params);
  if (id === null) return idInvalido();
  return adminBorrar(() => api.rechazarSugerencia(id));
}
