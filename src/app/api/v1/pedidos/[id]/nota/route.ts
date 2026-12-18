import type { NextRequest } from "next/server";
import { jsonError, prismaErrorResponse, zodDetails } from "@/lib/api/http";
import { requireClienteApi } from "@/lib/auth/apiAuth";
import { idPedido } from "@/lib/pedidos/id";
import { PedidoError, pedidoService } from "@/lib/services/pedido.service";
import { notaPedidoSchema } from "@/lib/validators/pedido";

export const dynamic = "force-dynamic";

/** Cambia la nota de un pedido del cliente de la sesión. */
export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const acceso = await requireClienteApi();
  if (!acceso.ok) return jsonError(acceso.status, acceso.error);
  const id = idPedido((await params).id);
  if (!id) return jsonError(404, "Pedido no encontrado");
  const parsed = notaPedidoSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Datos inválidos", zodDetails(parsed.error));
  try {
    return Response.json({ data: await pedidoService.guardarNota(acceso.userId, id, parsed.data.nota) });
  } catch (error) {
    if (error instanceof PedidoError) return jsonError(error.status, error.message);
    return prismaErrorResponse(error);
  }
}
