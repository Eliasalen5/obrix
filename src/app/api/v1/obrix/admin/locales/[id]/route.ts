import type { NextRequest } from "next/server";
import { jsonError, zodDetails } from "@/lib/api/http";
import { prisma } from "@/lib/prisma";
import { requireObrixAdmin } from "@/lib/obrix/servidor/permisos";
import { estadoLocalSchema } from "@/lib/validators/obrix";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

/** Activa, suspende o vuelve a dejar pendiente un local. */
export async function PUT(request: NextRequest, { params }: Context) {
  const acceso = await requireObrixAdmin();
  if (!acceso.ok) return jsonError(acceso.status, acceso.error);

  const idTexto = (await params).id;
  if (!/^\d+$/.test(idTexto)) return jsonError(400, "Datos inválidos", [{ path: "id", message: "Id de local inválido" }]);
  const parsed = estadoLocalSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Datos inválidos", zodDetails(parsed.error));

  const existente = await prisma.local.findUnique({ where: { id: Number(idTexto) }, select: { id: true } });
  if (!existente) return jsonError(404, "No existe el local");
  const local = await prisma.local.update({
    where: { id: existente.id },
    data: { estado: parsed.data.estado },
    select: { id: true, nombre: true, estado: true },
  });
  return Response.json({ data: local });
}
