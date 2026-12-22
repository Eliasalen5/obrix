import type { NextRequest } from "next/server";
import * as api from "@/lib/obrix/servidor/api";
import { adminEscribir, idDeLaRuta, idInvalido } from "@/lib/obrix/servidor/rutasAdmin";
import { decisionSchema } from "@/lib/validators/obrix";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

/** Acepta la propuesta emparejando con un producto o creando/completando uno nuevo. */
export async function POST(request: NextRequest, { params }: Context) {
  const id = await idDeLaRuta(params);
  if (id === null) return idInvalido();
  return adminEscribir(request, decisionSchema, async (decision) => {
    await api.resolverSugerencia(id, decision);
    return { resuelta: true };
  });
}
