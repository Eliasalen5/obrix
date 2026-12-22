import type { ResultadoProyecto } from "@/lib/validators/proyecto";

/** Un producto pedido, con el precio del momento (foto guardada en Pedido.items). */
export interface ItemPedido {
  ofertaId: number;
  /** Código con el que el local lo conoce. */
  codigo: string;
  producto: string;
  /** Presentación: "20 L". */
  envase: string;
  packs: number;
  precio: number;
  subtotal: number;
  /** Para qué lo necesita el cliente ("Látex interior"). */
  para: string;
  /** Lo que conviene confirmar antes de entregar. */
  aviso?: string;
}

type Grupo = ResultadoProyecto["grupos"][number];
type Item = Grupo["items"][number];
export type GrupoPedible = Omit<Grupo, "items"> & { localId: number; items: (Item & Required<Pick<Item, "lineas">>)[] };

/** Lo que se le pide a cada local, o null si la recomendación es vieja y no dice qué ofertas eran. */
export function gruposPedibles(r: ResultadoProyecto): GrupoPedible[] | null {
  const completos = r.grupos.every((g) => g.localId && g.items.length && g.items.every((it) => it.lineas?.length));
  return completos ? (r.grupos as GrupoPedible[]) : null;
}

/** Local, ofertas y cantidades en un texto: si no cambia, es el mismo pedido. */
export const contenidoDe = (g: GrupoPedible): string =>
  `${g.localId}:${g.items
    .flatMap((it) => it.lineas.map((l) => `${l.ofertaId}x${l.packs}`))
    .sort()
    .join(",")}`;
