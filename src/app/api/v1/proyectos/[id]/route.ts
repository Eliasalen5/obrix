import type { NextRequest } from "next/server";
import { jsonError, prismaErrorResponse, zodDetails } from "@/lib/api/http";
import { requireClienteApi } from "@/lib/auth/apiAuth";
import { proyectoService } from "@/lib/services/proyecto.service";
import { idProyectoSchema } from "@/lib/validators/proyecto";

export const dynamic = "force-dynamic";

/** Borra un proyecto del cliente de la sesión. Uno ajeno responde igual que uno que no existe. */
export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const acceso = await requireClienteApi();
  if (!acceso.ok) return jsonError(acceso.status, acceso.error);
  const id = idProyectoSchema.safeParse((await params).id);
  if (!id.success) return jsonError(400, "Datos inválidos", zodDetails(id.error));
  try {
    if (!(await proyectoService.borrar(acceso.userId, id.data))) return jsonError(404, "Proyecto no encontrado");
    return new Response(null, { status: 204 });
  } catch (error) {
    return prismaErrorResponse(error);
  }
}
