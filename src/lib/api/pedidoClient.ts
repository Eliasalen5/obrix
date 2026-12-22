import { pesos } from "@/lib/proyectos/formato";
import { request } from "./httpClient";

const BASE = "/api/v1/pedidos";

/** Un pedido se abre; varios (uno por local) se ven en la lista. */
export const rutaPedidos = (ids: number[]) => (ids.length === 1 ? `/cliente/pedidos/${ids[0]}` : "/cliente/pedidos");

/** Texto del botón. `totalNuevo`: los precios cambiaron y se pide con los de hoy. */
export function textoPedir(locales: number, totalNuevo?: number | null): string {
  if (totalNuevo != null) return `Realizar pedido por ${pesos(totalNuevo)}`;
  return locales > 1 ? `Realizar pedido a los ${locales} locales` : "Realizar pedido al local";
}

export type ResultadoPedir =
  | { ok: true; ids: number[] }
  /** `total`: el de hoy, si lo que cambió fueron los precios. */
  | { ok: false; status: number; error: string; total: number | null };

export const pedidoApi = {
  async crear(clave: string, total: number): Promise<ResultadoPedir> {
    const r = await request<{ ids: number[] }>(BASE, { method: "POST", body: JSON.stringify({ clave, total }) });
    if (r.ok) return { ok: true, ids: r.data.ids };
    const nuevo = r.status === 409 ? r.details?.find((d) => d.path === "total") : undefined;
    return { ok: false, status: r.status, error: r.error, total: nuevo ? Number(nuevo.message) : null };
  },
  guardarNota: (id: number, nota: string) => request<{ nota: string }>(`${BASE}/${id}/nota`, { method: "PUT", body: JSON.stringify({ nota }) }),
};
