import { z } from "zod";

const entero = z.coerce.number().int().positive();

/** "1,2,3" → [1, 2, 3] (hasta `max` ids). Vacío o ausente → undefined. */
const listaDeIds = (max: number) =>
  z
    .string()
    .trim()
    .optional()
    .transform((v, ctx) => {
      if (!v) return undefined;
      const ids = v.split(",").map((x) => Number(x.trim()));
      if (ids.length > max || ids.some((n) => !Number.isInteger(n) || n <= 0)) {
        ctx.addIssue({ code: "custom", message: `Lista de ids inválida (hasta ${max})` });
        return z.NEVER;
      }
      return ids;
    });

const numeroOpcional = z
  .string()
  .trim()
  .optional()
  .transform((v, ctx) => {
    if (v === undefined || v === "") return undefined;
    const n = Number(v);
    if (!Number.isFinite(n) || n < 0) {
      ctx.addIssue({ code: "custom", message: "Número inválido" });
      return z.NEVER;
    }
    return n;
  });

/** { clave de atributo: valores elegidos }, en JSON. */
const atributosFiltro = z
  .string()
  .optional()
  .transform((v, ctx) => {
    if (!v) return undefined;
    try {
      const parsed = z.record(z.string().max(60), z.array(z.string().max(120)).max(30)).safeParse(JSON.parse(v));
      if (parsed.success && Object.keys(parsed.data).length <= 30) return parsed.data;
    } catch {
      // cae al error de abajo
    }
    ctx.addIssue({ code: "custom", message: "Filtro de atributos inválido" });
    return z.NEVER;
  });

export const MAX_FICHAS = 4;

export const busquedaQuerySchema = z.object({
  texto: z.string().trim().max(200).optional(),
  categoriaId: entero.optional(),
  marcaIds: listaDeIds(50),
  localIds: listaDeIds(50),
  precioMin: numeroOpcional,
  precioMax: numeroOpcional,
  atributos: atributosFiltro,
});

export const idProductoSchema = entero;

export const fichasQuerySchema = z.object({
  ids: z
    .string()
    .trim()
    .transform((v) => v.split(",").map((x) => Number(x.trim())))
    .pipe(z.array(z.number().int().positive()).min(1).max(MAX_FICHAS)),
});

export type BusquedaQuery = z.infer<typeof busquedaQuerySchema>;
