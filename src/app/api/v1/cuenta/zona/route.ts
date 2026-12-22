import type { NextRequest } from "next/server";
import { jsonError, prismaErrorResponse, zodDetails } from "@/lib/api/http";
import { requireCuentaApi } from "@/lib/auth/apiAuth";
import { cuentaService } from "@/lib/services/cuenta.service";
import { zonaUsuarioSchema } from "@/lib/validators/auth";

export const dynamic = "force-dynamic";

/** Zona del perfil del usuario de la sesión (null si no eligió). */
export async function GET() {
  const acceso = await requireCuentaApi();
  if (!acceso.ok) return jsonError(acceso.status, acceso.error);
  try {
    return Response.json({ data: { zona: await cuentaService.obtenerZona(acceso.userId) } });
  } catch (error) {
    return prismaErrorResponse(error);
  }
}

/** Cambia la zona del perfil. Solo zonas de la lista fija. */
export async function PUT(request: NextRequest) {
  const acceso = await requireCuentaApi();
  if (!acceso.ok) return jsonError(acceso.status, acceso.error);
  const parsed = zonaUsuarioSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Datos inválidos", zodDetails(parsed.error));
  try {
    return Response.json({ data: { zona: await cuentaService.guardarZona(acceso.userId, parsed.data.zona) } });
  } catch (error) {
    return prismaErrorResponse(error);
  }
}
