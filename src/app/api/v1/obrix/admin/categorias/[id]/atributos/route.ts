import type { NextRequest } from "next/server";
import * as api from "@/lib/obrix/servidor/api";
import { adminLeer, idDeLaRuta, idInvalido } from "@/lib/obrix/servidor/rutasAdmin";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

/** Atributos propios de la categoría y todos los que le llegan (propios + heredados). */
export async function GET(_request: NextRequest, { params }: Context) {
  const id = await idDeLaRuta(params);
  if (id === null) return idInvalido();
  return adminLeer(async () => ({
    propios: await api.obtenerAtributosPropios(id),
    todos: await api.obtenerAtributosDeCategoria(id),
  }));
}
