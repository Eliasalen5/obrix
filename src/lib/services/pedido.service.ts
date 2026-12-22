import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { contenidoDe, gruposPedibles, type GrupoPedible, type ItemPedido } from "@/lib/pedidos/pedible";
import { numero, pesos } from "@/lib/proyectos/formato";
import type { CrearPedidoInput } from "@/lib/validators/pedido";
import type { ResultadoProyecto } from "@/lib/validators/proyecto";

export const MAX_PEDIDOS_LISTADOS = 200;

export class PedidoError extends Error {
  constructor(
    public status: 404 | 409,
    message: string,
    /** Total de hoy, cuando lo que cambió son los precios. */
    public total?: number,
  ) {
    super(message);
  }
}

const centavos = (x: number) => Math.round(x * 100) / 100;
const huellaDe = (g: GrupoPedible) => createHash("sha256").update(contenidoDe(g)).digest("hex");

/** Arma los ítems con los datos y precios que tiene hoy el local. Falla si algo ya no se vende. */
async function itemsPorGrupo(grupos: GrupoPedible[]): Promise<ItemPedido[][]> {
  const ofertas = await prisma.oferta.findMany({
    where: { id: { in: grupos.flatMap((g) => g.items.flatMap((it) => it.lineas.map((l) => l.ofertaId))) } },
    select: {
      id: true, localId: true, codigoLocal: true, nombreOriginal: true, precio: true, cantidad: true, stock: true, enUltimaLista: true,
      unidad: { select: { simbolo: true } },
      producto: { select: { nombre: true } },
      local: { select: { estado: true } },
    },
  });
  const porId = new Map(ofertas.map((o) => [o.id, o]));

  return grupos.map((g) =>
    g.items.flatMap((it) =>
      it.lineas.map(({ ofertaId, packs }, i) => {
        const o = porId.get(ofertaId);
        if (o && o.localId === g.localId && o.local.estado !== "activo") throw new PedidoError(409, `${g.local} no está recibiendo pedidos por ahora.`);
        if (!o || o.localId !== g.localId || !o.enUltimaLista || o.stock === false)
          throw new PedidoError(409, `${g.local} ya no tiene «${it.producto}». Pedí una recomendación nueva para reemplazarlo.`);
        const precio = Number(o.precio);
        return {
          ofertaId,
          codigo: o.codigoLocal,
          producto: o.producto?.nombre ?? o.nombreOriginal,
          envase: `${numero(Number(o.cantidad))} ${o.unidad.simbolo}`,
          packs,
          precio,
          subtotal: centavos(packs * precio),
          para: it.nombre,
          ...(it.aviso && i === 0 ? { aviso: it.aviso } : {}),
        };
      }),
    ),
  );
}

/** Pedidos ya hechos de exactamente esta recomendación, uno por local; null si falta alguno. */
async function yaHechos(clienteId: string, proyectoId: string, grupos: GrupoPedible[]): Promise<number[] | null> {
  const hechos = await prisma.pedido.findMany({
    where: { clienteId, proyectoId, huella: { in: grupos.map(huellaDe) } },
    select: { id: true },
  });
  return hechos.length === grupos.length ? hechos.map((p) => p.id) : null;
}

const RESUMEN = {
  id: true, titulo: true, total: true, nota: true, notaAt: true, createdAt: true,
  local: { select: { nombre: true, direccion: true, telefono: true } },
  cliente: { select: { nombre: true, telefono: true, email: true } },
} as const;

export const pedidoService = {
  /**
   * Le pide a cada local lo que le toca de la recomendación guardada: un pedido por local, todos o ninguno.
   * Repetirlo devuelve los mismos pedidos. Los precios son los de hoy en la base; si el total no es el que vio el
   * cliente, no se pide y se le informa el nuevo.
   */
  async crear(clienteId: string, { clave, total }: CrearPedidoInput): Promise<number[]> {
    const proyecto = await prisma.proyecto.findUnique({
      where: { usuarioId_clave: { usuarioId: clienteId, clave } },
      select: { id: true, titulo: true, resultado: true },
    });
    if (!proyecto) throw new PedidoError(404, "No encontramos esta recomendación. Probá de nuevo.");
    const grupos = gruposPedibles(proyecto.resultado as unknown as ResultadoProyecto);
    if (!grupos) throw new PedidoError(409, "Esta recomendación es anterior a los pedidos. Empezá un proyecto nuevo para pedir.");

    const hechos = await yaHechos(clienteId, proyecto.id, grupos);
    if (hechos) return hechos;

    const items = await itemsPorGrupo(grupos);
    const totales = items.map((lista) => centavos(lista.reduce((t, it) => t + it.subtotal, 0)));
    const totalHoy = centavos(totales.reduce((t, x) => t + x, 0));
    if (Math.abs(totalHoy - total) >= 1) throw new PedidoError(409, `Cambiaron los precios: ahora el total es ${pesos(totalHoy)}.`, totalHoy);

    const pedidos = await prisma.$transaction(
      grupos.map((g, i) => {
        const clavePedido = { proyectoId: proyecto.id, localId: g.localId, huella: huellaDe(g) };
        return prisma.pedido.upsert({
          where: { proyectoId_localId_huella: clavePedido },
          create: { ...clavePedido, clienteId, titulo: proyecto.titulo, items: items[i] as object[], total: totales[i] },
          update: {}, // dos clics a la vez: queda el primero
          select: { id: true },
        });
      }),
    );
    return pedidos.map((p) => p.id);
  },

  /** Los pedidos ya hechos de un proyecto guardado (null si todavía no se pidió, o si no se puede pedir). */
  async deProyecto(clienteId: string, proyectoId: string, resultado: ResultadoProyecto): Promise<number[] | null> {
    const grupos = gruposPedibles(resultado);
    return grupos ? yaHechos(clienteId, proyectoId, grupos) : null;
  },

  listarDeCliente(clienteId: string) {
    return prisma.pedido.findMany({ where: { clienteId }, orderBy: { id: "desc" }, take: MAX_PEDIDOS_LISTADOS, select: RESUMEN });
  },

  listarDeLocal(localId: number) {
    return prisma.pedido.findMany({ where: { localId }, orderBy: { id: "desc" }, take: MAX_PEDIDOS_LISTADOS, select: RESUMEN });
  },

  /** `null` si no existe o es de otro cliente. */
  obtenerDeCliente(clienteId: string, id: number) {
    return prisma.pedido.findFirst({ where: { id, clienteId }, select: { ...RESUMEN, items: true } });
  },

  /** `null` si no existe o es de otro local. */
  obtenerDeLocal(localId: number, id: number) {
    return prisma.pedido.findFirst({ where: { id, localId }, select: { ...RESUMEN, items: true } });
  },

  /** Solo el cliente que hizo el pedido puede cambiar su nota. */
  async guardarNota(clienteId: string, id: number, nota: string): Promise<{ nota: string }> {
    const { count } = await prisma.pedido.updateMany({ where: { id, clienteId }, data: { nota, notaAt: new Date() } });
    if (!count) throw new PedidoError(404, "Pedido no encontrado");
    return { nota };
  },
};

export type PedidoResumen = Awaited<ReturnType<typeof pedidoService.listarDeCliente>>[number];
export type PedidoDetalle = NonNullable<Awaited<ReturnType<typeof pedidoService.obtenerDeCliente>>>;
