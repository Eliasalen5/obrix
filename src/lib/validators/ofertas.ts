import { z } from "zod";
import { ORDENES } from "@/lib/obrix/dominio/busqueda";

/** Lo que llega después del "?" en /ofertas. Un valor inválido se ignora: la pantalla nunca falla por una dirección mal escrita. */
const primero = (v: unknown) => (Array.isArray(v) ? v[0] : v);
const PRECIO = /^(\d{1,12}(?:\.\d{1,2})?)?-(\d{1,12}(?:\.\d{1,2})?)?$/;

const querySchema = z.object({
  q: z.preprocess(primero, z.string().trim().max(200).catch("")),
  orden: z.preprocess(primero, z.enum(ORDENES).catch("relevancia")),
  precio: z.preprocess(primero, z.string().regex(PRECIO).catch("-")),
});
const valoresSchema = z.array(z.string().min(1).max(120)).min(1).max(30);

export function leerQueryOfertas(query: Record<string, string | string[] | undefined>) {
  const { q, orden, precio } = querySchema.parse(query);
  const [, min, max] = PRECIO.exec(precio) ?? [];
  const atributos: Record<string, string[]> = {};
  for (const [clave, valor] of Object.entries(query)) {
    const nombre = /^f_([a-z0-9_]{1,60})$/.exec(clave)?.[1];
    if (!nombre || valor === undefined || Object.keys(atributos).length >= 30) continue;
    const valores = valoresSchema.safeParse([...new Set([valor].flat())]);
    if (valores.success) atributos[nombre] = valores.data;
  }
  return { texto: q, orden, precioMin: min ? Number(min) : null, precioMax: max ? Number(max) : null, atributos };
}

export type OfertasQuery = ReturnType<typeof leerQueryOfertas>;
