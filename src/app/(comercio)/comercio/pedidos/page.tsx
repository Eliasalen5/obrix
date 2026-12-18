import type { Metadata } from "next";
import ActualizarSolo from "@/components/pedidos/ActualizarSolo";
import ListaPedidos from "@/components/pedidos/ListaPedidos";
import { EmptyState, PageHeader } from "@/components/ui";
import { requireObrixLocal } from "@/lib/obrix/servidor/permisos";
import { pedidoService } from "@/lib/services/pedido.service";

export const metadata: Metadata = { title: "Pedidos recibidos | Obrix" };
export const dynamic = "force-dynamic";

export default async function PedidosRecibidosPage() {
  const acceso = await requireObrixLocal();
  const pedidos = acceso.ok ? await pedidoService.listarDeLocal(acceso.localId) : [];
  return (
    <div className="max-w-3xl space-y-4">
      <ActualizarSolo />
      <PageHeader title="Pedidos recibidos" description="Los pedidos nuevos aparecen primero. La lista se actualiza sola." />
      {!acceso.ok ? (
        <EmptyState title={acceso.error} />
      ) : pedidos.length ? (
        <ListaPedidos pedidos={pedidos} base="/comercio/pedidos" de="cliente" />
      ) : (
        <EmptyState title="Todavía no recibiste pedidos" description="Cuando un cliente te haga un pedido desde su recomendación, lo vas a ver acá." />
      )}
    </div>
  );
}
