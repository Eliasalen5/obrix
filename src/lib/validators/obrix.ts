import { z } from "zod";
import { zonaSchema } from "@/lib/zonas";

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

// ---------------------------------------------------------------------------
// Carga del comercio
// ---------------------------------------------------------------------------

/** Para ADMIN: con qué local trabajar. Un COMERCIO lo ignora (usa el suyo). */
export const localIdQuerySchema = z.object({ localId: entero.optional() });

export const ofertaSchema = z.object({
  codigoLocal: texto(60),
  nombreOriginal: texto(300),
  precio: z.number().positive().max(1_000_000_000),
  presentacion: textoOpcional(120),
  cantidad: z.number().positive().max(1_000_000),
  unidadCodigo: texto(10),
  stock: z.boolean().nullish(),
});

export const ofertaCambiosSchema = ofertaSchema
  .partial()
  .refine((c) => Object.keys(c).length > 0, "No hay cambios para guardar");

/** Con productoId se cambia a qué producto del catálogo apunta la oferta (null la deja sin producto). */
export const ofertaAdminCambiosSchema = ofertaSchema
  .partial()
  .extend({ productoId: z.number().int().positive().nullable().optional() })
  .refine((c) => Object.keys(c).length > 0, "No hay cambios para guardar");

/** El local eligió un producto que ya existe: solo carga su precio. */
export const crearOfertaSchema = z.object({
  productoId: z.number().int().positive(),
  oferta: ofertaSchema,
});

/** Producto nuevo (queda provisorio, a revisión) más la oferta del local. El estado no lo elige el comercio. */
export const productoNuevoSchema = productoSchema.omit({ estado: true });
export const crearProductoYOfertaSchema = z.object({
  producto: productoNuevoSchema,
  oferta: ofertaSchema,
});

export const textoQuerySchema = z.object({ texto: z.string().trim().min(1).max(300) });

export const CAMPOS_IMPORTACION = [
  "codigo_local", "nombre", "precio", "marca", "gtin", "presentacion",
  "cantidad", "unidad", "categoria", "descripcion", "stock",
] as const;

export const mapeoSchema = z.object(
  Object.fromEntries(CAMPOS_IMPORTACION.map((c) => [c, z.string().trim().min(1).max(200).optional()])) as Record<
    (typeof CAMPOS_IMPORTACION)[number],
    z.ZodOptional<z.ZodString>
  >,
).strict();

export const MAX_FILAS_IMPORTACION = 5000;

export const importacionSchema = z.object({
  archivoNombre: texto(200),
  mapeo: mapeoSchema,
  /** Las filas del archivo tal cual (encabezado → texto). El servidor las valida de nuevo. */
  filas: z
    .array(z.record(z.string().max(200), z.string().max(1000)).refine((f) => Object.keys(f).length <= 80, "Demasiadas columnas"))
    .min(1, "El archivo no tiene filas")
    .max(MAX_FILAS_IMPORTACION, `Hasta ${MAX_FILAS_IMPORTACION} filas por archivo`),
});

// ---------------------------------------------------------------------------
// Revisión, ubicación, avisos y entorno de pruebas
// ---------------------------------------------------------------------------

export const sugerenciasQuerySchema = z.object({ estado: z.enum(["pendiente", "revisadas"]).default("pendiente") });

/** Qué hace el revisor con una propuesta: emparejar con un producto existente o crear/completar uno. */
export const decisionSchema = z.discriminatedUnion("tipo", [
  z.object({
    tipo: z.literal("emparejar"),
    productoId: z.number().int().positive(),
    tipoId: z.string().trim().max(80).nullish(),
  }),
  z.object({ tipo: z.literal("nuevo"), producto: productoNuevoSchema }),
]);

export const MAX_LOTE_REVISION = 500;
export const aceptarLoteSchema = z.object({
  ids: z.array(z.number().int().positive()).min(1).max(MAX_LOTE_REVISION),
});

export const zonaLocalSchema = z.object({ zona: zonaSchema });

export const avisosSchema = z.object({
  textos: z.array(z.string().trim().min(1).max(300)).min(1).max(20),
});

export const cargarPruebasSchema = z.object({
  /** Claves de los casos a cargar (ver GET /pruebas). */
  codigos: z.array(z.string().max(300)).max(300),
  /** Líneas propias: "nombre; precio; marca; código de barras; cantidad; unidad; categoría". */
  propias: z.string().max(20_000).default(""),
});

/** Pedido a la IA de la Consola: el prompt que arma el motor (conversación + catálogo del tema). */
export const consolaIaSchema = z.object({ prompt: z.string().min(1).max(60_000) });

export const ESTADOS_LOCAL = ["pendiente", "activo", "suspendido"] as const;
export const estadoLocalSchema = z.object({ estado: z.enum(ESTADOS_LOCAL) });
