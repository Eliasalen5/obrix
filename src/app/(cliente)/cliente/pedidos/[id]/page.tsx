import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getServerSession } from "next-auth";
import DetallePedido from "@/components/pedidos/DetallePedido";
import NotaPedido from "@/components/pedidos/NotaPedido";
import { PageHeader } from "@/components/ui";
import { authOptions } from "@/lib/auth/options";
import { sessionUser } from "@/lib/auth/sessionUser";
import { idPedido } from "@/lib/pedidos/id";
import { fechaHora } from "@/lib/proyectos/formato";
import { pedidoService } from "@/lib/services/pedido.service";

export const metadata: Metadata = { title: "Pedido | Obrix" };
export const dynamic = "force-dynamic";

export default async function PedidoPage({ params }: { params: Promise<{ id: string }> }) {
  const userId = sessionUser(await getServerSession(authOptions))?.id;
  const id = idPedido((await params).id);
  const pedido = userId && id ? await pedidoService.obtenerDeCliente(userId, id) : null;
  if (!pedido) notFound();

  const { local, cliente } = pedido;
  return (
    <>
      <Link href="/cliente/pedidos" className="obx-sec block w-fit hover:underline">
        ← Mis pedidos
      </Link>
      <PageHeader eyebrow={`Pedido n.º ${pedido.id}`} title={local.nombre} description={`${pedido.titulo} · ${fechaHora(pedido.createdAt)}`} />
      <section className="obx-panel text-sm" aria-label="Estado del pedido">
        <p className="font-semibold">Le enviamos tu pedido al local.</p>
        <p className="mt-1">
          {[local.direccion, local.telefono && `Tel. ${local.telefono}`].filter(Boolean).join(" · ")}
        </p>
        <p className="obx-sec mt-1">
          Para coordinar la compra, el local ve tu nombre y tu {cliente.telefono ? "teléfono" : "email"}.
        </p>
      </section>
      <DetallePedido pedido={pedido} />
      <NotaPedido key={pedido.id} id={pedido.id} nota={pedido.nota} />
    </>
  );
}
