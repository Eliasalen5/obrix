import type { ItemPedido } from "@/lib/pedidos/pedible";
import { pesos } from "@/lib/proyectos/formato";
import type { PedidoDetalle } from "@/lib/services/pedido.service";

/** Los productos del pedido, tal como se pidieron. `conCodigo`: muestra el código con el que el local los conoce. */
export default function DetallePedido({ pedido, conCodigo = false }: { pedido: PedidoDetalle; conCodigo?: boolean }) {
  const items = pedido.items as unknown as ItemPedido[];
  return (
    <section className="obx-panel" aria-label="Productos del pedido">
      <ul className="divide-y divide-neutral-200">
        {items.map((it, i) => (
          <li key={i} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 py-3 first:pt-0">
            <div>
              <div className="font-semibold">{it.producto}</div>
              <div className="obx-sec">
                {conCodigo && `Código ${it.codigo} · `}
                {it.para}
              </div>
            </div>
            <div className="text-right tabular-nums">
              <div className="font-semibold">{pesos(it.subtotal)}</div>
              <div className="obx-sec">
                {it.packs} × {pesos(it.precio)}
              </div>
            </div>
            <div className="col-span-2 text-sm">
              {it.packs} × {it.envase}
            </div>
            {it.aviso && (
              <p className="col-span-2 rounded-lg bg-[#fff7e6] px-3 py-2 text-sm text-[#874d00]">
                <b>A confirmar:</b> {it.aviso}
              </p>
            )}
          </li>
        ))}
      </ul>
      <div className="flex items-baseline justify-between border-t border-neutral-900 pt-3">
        <span className="font-semibold">Total</span>
        <span className="text-xl font-semibold tabular-nums">{pesos(Number(pedido.total))}</span>
      </div>
    </section>
  );
}
