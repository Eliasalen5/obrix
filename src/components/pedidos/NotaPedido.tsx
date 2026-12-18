"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "antd";
import { pedidoApi } from "@/lib/api/pedidoClient";
import { MAX_NOTA } from "@/lib/validators/pedido";

/** Nota del cliente para el local: se puede cambiar cuando quiera. */
export default function NotaPedido({ id, nota }: { id: number; nota: string }) {
  const router = useRouter();
  const [texto, setTexto] = useState(nota);
  const [guardada, setGuardada] = useState(nota);
  const [guardando, setGuardando] = useState(false);
  const [estado, setEstado] = useState<{ ok: boolean; texto: string } | null>(null);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setGuardando(true);
    const r = await pedidoApi.guardarNota(id, texto);
    setGuardando(false);
    if (!r.ok) return setEstado({ ok: false, texto: r.error });
    setTexto(r.data.nota);
    setGuardada(r.data.nota);
    setEstado({ ok: true, texto: "Nota guardada. El local ya la puede ver." });
    router.refresh();
  }

  return (
    <form onSubmit={guardar} className="obx-panel">
      <label htmlFor="nota" className="font-semibold">
        Nota para el local
      </label>
      <p className="obx-sec">Horario de retiro, consultas o lo que quieras aclarar. La podés cambiar cuando quieras.</p>
      <textarea
        id="nota"
        rows={4}
        maxLength={MAX_NOTA}
        value={texto}
        onChange={(e) => {
          setTexto(e.target.value);
          setEstado(null);
        }}
        className="mt-3 block w-full rounded-lg border border-neutral-300 bg-white p-3 text-base focus:border-[#ff6600] focus:outline-none"
      />
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button type="primary" htmlType="submit" loading={guardando} disabled={texto.trim() === guardada}>
          Guardar nota
        </Button>
        <span role="status" className={estado?.ok === false ? "text-sm text-red-600" : "obx-sec"}>
          {estado?.texto}
        </span>
      </div>
    </form>
  );
}
