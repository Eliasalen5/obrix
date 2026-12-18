"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { pedidoApi, rutaPedidos, textoPedir } from "@/lib/api/pedidoClient";

interface Props {
  clave: string;
  total: number;
  locales: number;
  /** Números de los pedidos ya hechos de esta recomendación (null si todavía no se pidió). */
  hechos: number[] | null;
}

/** Pedido desde un proyecto guardado. Mismo marcado que `pedidoHTML` en montarConsola.ts: si cambia uno, cambia el otro. */
export default function BotonPedido({ clave, total, locales, hechos }: Props) {
  const router = useRouter();
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<{ error: string; total: number | null } | null>(null);

  if (hechos)
    return (
      <div className="pedir">
        <button type="button" className="prim" onClick={() => router.push(rutaPedidos(hechos))}>
          {hechos.length > 1 ? "Ver mis pedidos" : "Ver mi pedido"}
        </button>
      </div>
    );

  async function pedir() {
    setEnviando(true);
    const r = await pedidoApi.crear(clave, aviso?.total ?? total);
    if (r.ok) return router.push(rutaPedidos(r.ids));
    setAviso(r);
    setEnviando(false);
  }

  return (
    <div className="pedir">
      {aviso && <p role="alert">{aviso.error}</p>}
      <button type="button" className="prim" disabled={enviando} onClick={pedir}>
        {enviando ? "Enviando el pedido…" : textoPedir(locales, aviso?.total)}
      </button>
    </div>
  );
}
