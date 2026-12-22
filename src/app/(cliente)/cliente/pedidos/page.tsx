import type { Metadata } from "next";
import Link from "next/link";
import { getServerSession } from "next-auth";
import ListaPedidos from "@/components/pedidos/ListaPedidos";
import { EmptyState, PageHeader } from "@/components/ui";
import { authOptions } from "@/lib/auth/options";
import { sessionUser } from "@/lib/auth/sessionUser";
import { pedidoService } from "@/lib/services/pedido.service";

export const metadata: Metadata = { title: "Mis pedidos | Obrix" };
export const dynamic = "force-dynamic";

export default async function MisPedidosPage() {
  const userId = sessionUser(await getServerSession(authOptions))?.id;
  const pedidos = userId ? await pedidoService.listarDeCliente(userId) : [];
  return (
    <>
      <PageHeader title="Mis pedidos" description="Abrí un pedido para ver el detalle y dejarle una nota al local." />
      {pedidos.length ? (
        <ListaPedidos pedidos={pedidos} base="/cliente/pedidos" de="local" />
      ) : (
        <EmptyState
          title="Todavía no hiciste pedidos"
          description="Cuando el asistente te recomiende dónde comprar, vas a poder hacerle el pedido al local."
          action={
            <Link href="/cliente/proyecto" className="font-semibold text-[#b34700] underline">
              Ir a Proyectos
            </Link>
          }
        />
      )}
    </>
  );
}
