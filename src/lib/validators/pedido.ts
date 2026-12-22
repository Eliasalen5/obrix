import { z } from "zod";

export const MAX_NOTA = 1000;

/** El local, los productos y los precios salen de la base: del navegador solo viene qué recomendación es y el total que se vio. */
export const crearPedidoSchema = z.object({
  /** Clave de la conversación (Proyecto.clave). */
  clave: z.string().regex(/^[A-Za-z0-9-]{8,64}$/, "Clave inválida"),
  /** Total que vio el cliente: si los precios cambiaron no se pide sin avisarle. */
  total: z.number().finite().nonnegative(),
});

export const notaPedidoSchema = z.object({
  nota: z.string().trim().max(MAX_NOTA, `La nota puede tener hasta ${MAX_NOTA} caracteres`),
});

export type CrearPedidoInput = z.infer<typeof crearPedidoSchema>;
