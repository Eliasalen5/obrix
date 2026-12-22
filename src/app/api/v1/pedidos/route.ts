import type { NextRequest } from "next/server";
import { jsonError, prismaErrorResponse, zodDetails } from "@/lib/api/http";
import { requireClienteApi } from "@/lib/auth/apiAuth";
import { pedidoRateLimiter } from "@/lib/rate-limit";
import { PedidoError, pedidoService } from "@/lib/services/pedido.service";
import { crearPedidoSchema } from "@/lib/validators/pedido";

export const dynamic = "force-dynamic";

/** Le hace el pedido a cada local de una recomendación guardada del cliente. */
export async function POST(request: NextRequest) {
  const acceso = await requireClienteApi();
  if (!acceso.ok) return jsonError(acceso.status, acceso.error);
  const limite = await pedidoRateLimiter.check(acceso.userId);
  if (!limite.allowed) return jsonError(429, "Hiciste muchos pedidos seguidos. Esperá un momento.");
  const parsed = crearPedidoSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Datos inválidos", zodDetails(parsed.error));
  try {
    return Response.json({ data: { ids: await pedidoService.crear(acceso.userId, parsed.data) } }, { status: 201 });
  } catch (error) {
    if (error instanceof PedidoError)
      return jsonError(error.status, error.message, error.total == null ? undefined : [{ path: "total", message: String(error.total) }]);
    return prismaErrorResponse(error);
  }
}
