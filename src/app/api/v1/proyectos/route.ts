import type { NextRequest } from "next/server";
import { jsonError, prismaErrorResponse, zodDetails } from "@/lib/api/http";
import { requireClienteApi } from "@/lib/auth/apiAuth";
import { proyectoService } from "@/lib/services/proyecto.service";
import { proyectoSchema } from "@/lib/validators/proyecto";

export const dynamic = "force-dynamic";

const MAX_BYTES = 500 * 1024;

/** Guarda un chat que llegó a su recomendación en el historial del cliente. */
export async function POST(request: NextRequest) {
  const acceso = await requireClienteApi();
  if (!acceso.ok) return jsonError(acceso.status, acceso.error);

  const cuerpo = await request.text();
  if (cuerpo.length > MAX_BYTES) return jsonError(413, "El proyecto es demasiado grande");
  let json: unknown = null;
  try {
    json = JSON.parse(cuerpo);
  } catch {
    /* cae en la validación */
  }
  const parsed = proyectoSchema.safeParse(json);
  if (!parsed.success) return jsonError(400, "Datos inválidos", zodDetails(parsed.error));

  try {
    return Response.json({ data: await proyectoService.guardar(acceso.userId, parsed.data) });
  } catch (error) {
    return prismaErrorResponse(error);
  }
}
