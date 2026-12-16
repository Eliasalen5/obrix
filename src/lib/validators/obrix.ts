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

// ---------------------------------------------------------------------------
// Catálogo del admin
// ---------------------------------------------------------------------------

const texto = (max: number) => z.string().trim().min(1, "Es obligatorio").max(max);
const textoOpcional = (max: number) =>
  z.string().trim().max(max).nullish().transform((v) => (v ? v : null));

export const valorAtributoSchema = z.union([z.string().max(200), z.number().finite(), z.boolean()]);
export const atributosValoresSchema = z.record(z.string().max(60), valorAtributoSchema).refine(
  (a) => Object.keys(a).length <= 40,
  "Demasiados atributos",
);

export const categoriaSchema = z.object({
  nombre: texto(120),
  padreId: z.number().int().positive().nullable().default(null),
  etimCodigo: textoOpcional(40),
});

export const atributoSchema = z.object({
  categoriaId: z.number().int().positive(),
  clave: z.string().trim().max(60),
  nombre: texto(120),
  tipo: z.enum(["numero", "texto", "lista", "booleano"]),
  unidad: textoOpcional(20),
  valores: z.array(z.string().trim().min(1).max(120)).max(100).nullish().transform((v) => v ?? null),
  obligatorio: z.boolean().default(false),
  filtrable: z.boolean().default(false),
  claveComparacion: z.boolean().default(false),
});

export const marcaSchema = z.object({
  nombre: texto(120),
  alias: z.array(z.string().trim().max(120)).max(40).default([]),
});

export const sinonimoSchema = z.object({
  termino: texto(120),
  equivaleA: texto(120),
  tipo: z.enum(["generico", "marca_como_generico"]).default("generico"),
});

export const productoSchema = z.object({
  nombre: texto(200),
  marcaId: z.number().int().positive().nullish().transform((v) => v ?? null),
  marcaNueva: textoOpcional(120),
  categoriaId: z.number().int().positive(),
  modelo: textoOpcional(120),
  gtin: textoOpcional(14),
  atributos: atributosValoresSchema.default({}),
  contenido: z.number().positive().max(1_000_000),
  unidadCodigo: texto(10),
  tipoId: z.string().trim().max(80).nullish(),
  estado: z.enum(["provisorio", "aprobado"]).optional(),
});

export const productosQuerySchema = z.object({
  texto: z.string().trim().max(200).optional(),
  categoriaId: entero.optional(),
  estado: z.enum(["provisorio", "aprobado"]).optional(),
});

export const idTipoSchema = z.string().trim().regex(/^[a-z0-9_]{1,80}$/, "Id de tipo inválido");

export const tipoCambiosSchema = z
  .object({
    categoriaId: z.number().int().positive().nullable().optional(),
    activo: z.boolean().optional(),
    atributosFijos: atributosValoresSchema.optional(),
  })
  .refine((c) => Object.keys(c).length > 0, "No hay cambios para guardar");

export const sugerirTipoQuerySchema = z.object({ texto: z.string().trim().min(1).max(300) });
