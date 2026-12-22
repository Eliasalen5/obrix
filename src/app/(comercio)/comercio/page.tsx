import Link from "next/link";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth/options";
import { sessionUser } from "@/lib/auth/sessionUser";
import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/ui";

export const dynamic = "force-dynamic";

const ACCIONES = [
  { href: "/comercio/pedidos", titulo: "Pedidos recibidos", texto: "Lo que te pidieron los clientes, con sus notas." },
  { href: "/comercio/ofertas", titulo: "Mis productos", texto: "Precios, stock y estado de lo que vendés." },
  { href: "/comercio/cargar", titulo: "Cargar un producto", texto: "Buscá el producto en el catálogo y poné tu precio." },
  { href: "/comercio/importar", titulo: "Importar una lista", texto: "Subí tu lista de precios en Excel o CSV." },
  { href: "/comercio/historial", titulo: "Historial", texto: "Qué pasó con cada lista que importaste." },
  { href: "/comercio/local", titulo: "Datos del local", texto: "La ubicación que usa la Consola para calcular distancias." },
];

export default async function ComercioPanel() {
  const session = await getServerSession(authOptions);
  const userId = sessionUser(session)?.id;
  const usuario = userId ? await prisma.usuario.findUnique({ where: { id: userId }, select: { localId: true } }) : null;
  const local = usuario?.localId ? await prisma.local.findUnique({ where: { id: usuario.localId }, select: { nombre: true } }) : null;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Resumen"
        title={local ? local.nombre : "Tu comercio"}
        description="Cargá y mantené al día los precios de tu local."
      />
      {!local && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          Tu usuario todavía no está asociado a un local, así que no podés cargar productos. Pedile al administrador que te lo asigne.
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {ACCIONES.map((a) => (
          <Link key={a.href} href={a.href} className="obx-panel block transition-colors hover:border-[#ff6600]">
            <div className="font-semibold">{a.titulo}</div>
            <div className="obx-sec mt-1">{a.texto}</div>
          </Link>
        ))}
      </div>
    </div>
  );
}
