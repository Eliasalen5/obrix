import { jsonError } from "@/lib/api/http";
import { prisma } from "@/lib/prisma";
import { requireObrixAdmin } from "@/lib/obrix/servidor/permisos";

export const dynamic = "force-dynamic";

const ORDEN: Record<string, number> = { pendiente: 0, suspendido: 1, activo: 2 };

/** Los locales con su estado y quién los administra; los pendientes primero. */
export async function GET() {
  const acceso = await requireObrixAdmin();
  if (!acceso.ok) return jsonError(acceso.status, acceso.error);
  const locales = await prisma.local.findMany({
    select: {
      id: true, nombre: true, razonSocial: true, cuit: true, direccion: true, localidad: true, telefono: true, estado: true, createdAt: true,
      usuarios: { select: { nombre: true, email: true, telefono: true } },
      _count: { select: { ofertas: true } },
    },
    orderBy: { createdAt: "desc" },
  });
  const data = locales
    .map((l) => ({ ...l, ofertas: l._count.ofertas, _count: undefined }))
    .sort((a, b) => (ORDEN[a.estado] ?? 3) - (ORDEN[b.estado] ?? 3));
  return Response.json({ data });
}
