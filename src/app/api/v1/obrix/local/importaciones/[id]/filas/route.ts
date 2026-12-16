import type { NextRequest } from "next/server";
import * as api from "@/lib/obrix/servidor/api";
import { idDeLaRuta, idInvalido } from "@/lib/obrix/servidor/rutasAdmin";
import { importacionDelLocal } from "@/lib/obrix/servidor/importar";
import { localLeer } from "@/lib/obrix/servidor/rutasLocal";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

/** Fila por fila de una importación, con sus errores y avisos. */
export async function GET(request: NextRequest, { params }: Context) {
  const id = await idDeLaRuta(params);
  if (id === null) return idInvalido();
  return localLeer(
    request,
    ({ localId }) => {
      importacionDelLocal(localId, id);
      return api.obtenerFilasImportacion(id);
    },
    { filas: true },
  );
}
