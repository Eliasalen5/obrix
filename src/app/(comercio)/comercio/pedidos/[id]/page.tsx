import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import ActualizarSolo from "@/components/pedidos/ActualizarSolo";
import DetallePedido from "@/components/pedidos/DetallePedido";
import { PageHeader } from "@/components/ui";
import { requireObrixLocal } from "@/lib/obrix/servidor/permisos";
import { idPedido } from "@/lib/pedidos/id";
import { fechaHora } from "@/lib/proyectos/formato";
import { pedidoService } from "@/lib/services/pedido.service";

export const metadata: Metadata = { title: "Pedido recibido | Obrix" };
export const dynamic = "force-dynamic";

export default async function PedidoRecibidoPage({ params }: { params: Promise<{ id: string }> }) {
  const acceso = await requireObrixLocal();
  const id = idPedido((await params).id);
  const pedido = acceso.ok && id ? await pedidoService.obtenerDeLocal(acceso.localId, id) : null;
  if (!pedido) notFound();

  const { cliente } = pedido;
  return (
    <div className="max-w-3xl space-y-4">
      <ActualizarSolo />
      <Link href="/comercio/pedidos" className="obx-sec block w-fit hover:underline">
        ← Pedidos recibidos
      </Link>
      <PageHeader eyebrow={`Pedido n.º ${pedido.id}`} title={cliente.nombre} description={`${pedido.titulo} · ${fechaHora(pedido.createdAt)}`} />
      <section className="obx-panel" aria-label="Contacto y nota del cliente">
        <p className="text-sm">
          {cliente.telefono ? (
            <a href={`tel:${cliente.telefono.replace(/[^\d+]/g, "")}`}>Tel. {cliente.telefono}</a>
          ) : (
            <a href={`mailto:${cliente.email}`}>{cliente.email}</a>
          )}
        </p>
        <h2 className="mt-3 font-semibold">Nota del cliente</h2>
        {pedido.nota ? <p className="mt-1 whitespace-pre-wrap break-words">{pedido.nota}</p> : <p className="obx-sec mt-1">No dejó ninguna nota.</p>}
        {pedido.nota && pedido.notaAt && <p className="obx-sec mt-1">Escrita el {fechaHora(pedido.notaAt)}</p>}
      </section>
      <DetallePedido pedido={pedido} conCodigo />
    </div>
  );
}
