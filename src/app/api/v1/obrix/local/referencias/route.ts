import type { NextRequest } from "next/server";
import * as api from "@/lib/obrix/servidor/api";
import { obtenerDatos } from "@/lib/obrix/servidor/contexto";
import { localLeer } from "@/lib/obrix/servidor/rutasLocal";

export const dynamic = "force-dynamic";

/** Lo que necesita el comercio para sus formularios: su local, marcas, unidades, categorías y tipos de la Consola. */
export async function GET(request: NextRequest) {
  return localLeer(request, async ({ localId }) => {
    const [locales, marcas, categorias, tipos] = await Promise.all([
      api.obtenerLocales(),
      api.obtenerMarcas(),
      api.obtenerCategorias(),
      api.obtenerTipos(),
    ]);
    return {
      local: locales.find((l) => l.id === localId) ?? null,
      marcas,
      categorias,
      tipos,
      unidades: obtenerDatos().unidades,
    };
  });
}
