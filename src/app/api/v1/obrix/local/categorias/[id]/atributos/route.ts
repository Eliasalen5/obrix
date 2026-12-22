import type { NextRequest } from "next/server";
import * as api from "@/lib/obrix/servidor/api";
import { idDeLaRuta, idInvalido } from "@/lib/obrix/servidor/rutasAdmin";
import { localLeer } from "@/lib/obrix/servidor/rutasLocal";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

/** Atributos que se piden al cargar un producto nuevo de esa categoría. */
export async function GET(request: NextRequest, { params }: Context) {
  const id = await idDeLaRuta(params);
  if (id === null) return idInvalido();
  return localLeer(request, () => api.obtenerAtributosDeCategoria(id));
}
