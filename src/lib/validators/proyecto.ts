import { z } from "zod";

const texto = (max: number) => z.string().trim().max(max);

const itemSchema = z.object({
  nombre: texto(200),
  cantidad: z.number().finite(),
  unidad: texto(40),
  producto: texto(300),
  envases: texto(200),
  subtotal: z.number().finite().nonnegative(),
  /** Lo que sobra de los envases, ya escrito ("1,09 L"). */
  sobra: texto(80).optional(),
  /** Lo que conviene confirmar con el local antes de comprar. */
  aviso: texto(1000).optional(),
  /** Qué ofertas son y cuántos envases de cada una: con esto se arma el pedido (los proyectos viejos no lo tienen). */
  lineas: z
    .array(z.object({ ofertaId: z.number().int().positive(), packs: z.number().int().positive().max(1_000_000) }))
    .min(1)
    .max(20)
    .optional(),
});

/** La recomendación tal como la vio el cliente (una foto: no cambia si después cambian los precios). */
export const resultadoSchema = z.object({
  mensaje: texto(3000),
  total: z.number().finite().nonnegative(),
  grupos: z
    .array(z.object({ local: texto(200), localId: z.number().int().positive().optional(), direccion: texto(300).optional(), items: z.array(itemSchema).max(100) }))
    .min(1)
    .max(20),
  sinElegir: z.array(texto(400)).max(50),
  /** Zona del cliente con la que se recomendó (los proyectos viejos no la tienen). */
  zona: texto(80).optional(),
});

export const proyectoSchema = z.object({
  clave: z.string().regex(/^[A-Za-z0-9-]{8,64}$/, "Clave inválida"),
  /** El trabajo en pocas palabras, como lo entendió la IA; sin esto se usa el primer mensaje. */
  titulo: texto(120).optional(),
  turnos: z
    .array(z.object({ rol: z.enum(["hola", "ia", "cli", "sis"]), texto: texto(4000) }))
    .min(1)
    .max(100),
  resultado: resultadoSchema,
});

/** Id de un proyecto en la URL (cuid). */
export const idProyectoSchema = z.string().regex(/^[a-z0-9]{20,40}$/, "Id inválido");

export type ProyectoInput = z.infer<typeof proyectoSchema>;
export type ResultadoProyecto = z.infer<typeof resultadoSchema>;
export type TurnoProyecto = ProyectoInput["turnos"][number];
