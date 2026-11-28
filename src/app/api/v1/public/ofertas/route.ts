import type { NextRequest } from "next/server";
import { jsonError, prismaErrorResponse, zodDetails } from "@/lib/api/http";
import { buscarOfertasPublicas } from "@/lib/ofertas/buscarOfertas";
import { listOfertasPublicasQuerySchema } from "@/lib/validators/ofertasPublicas";

/**
 * Ofertas visibles en la web pública y en la app mobile.
 * Solo devuelve ofertas activas de comercios activos (filtro en el servicio).
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const parsed = listOfertasPublicasQuerySchema.safeParse({
    q: searchParams.get("q") ?? undefined,
    categoria: searchParams.get("categoria") ?? undefined,
    subcategoria: searchParams.get("subcategoria") ?? undefined,
    comercioId: searchParams.get("comercioId") ?? undefined,
    take: searchParams.get("take") ?? undefined,
  });
  if (!parsed.success) {
    return jsonError(400, "Datos inválidos", zodDetails(parsed.error));
  }

  try {
    const ofertas = await buscarOfertasPublicas(parsed.data);
    return Response.json({ data: ofertas });
  } catch (error) {
    return prismaErrorResponse(error);
  }
}
