import Link from "next/link";
import { fechaHora, pesos } from "@/lib/proyectos/formato";
import { MAX_PEDIDOS_LISTADOS, type PedidoResumen } from "@/lib/services/pedido.service";

/** Pedidos del más nuevo al más viejo. `de`: a quién se nombra en cada uno (el local o el cliente). */
export default function ListaPedidos({ pedidos, base, de }: { pedidos: PedidoResumen[]; base: string; de: "local" | "cliente" }) {
  return (
    <>
      <ul className="space-y-3">
        {pedidos.map((p) => (
          <li key={p.id}>
            <Link href={`${base}/${p.id}`} className="obx-panel block text-inherit transition-colors hover:border-[#ff6600]">
              <div className="flex items-baseline justify-between gap-4">
                <span className="min-w-0 truncate font-semibold">{p[de].nombre}</span>
                <span className="whitespace-nowrap font-semibold tabular-nums">{pesos(Number(p.total))}</span>
              </div>
              <div className="obx-sec mt-1">
                Pedido n.º {p.id} · {fechaHora(p.createdAt)}
              </div>
              <div className="mt-1 truncate text-sm">{p.titulo}</div>
              {p.nota && <div className="obx-sec mt-1 truncate">Nota: {p.nota}</div>}
            </Link>
          </li>
        ))}
      </ul>
      {pedidos.length === MAX_PEDIDOS_LISTADOS && <p className="obx-sec mt-3">Se muestran los últimos {MAX_PEDIDOS_LISTADOS} pedidos.</p>}
    </>
  );
}
