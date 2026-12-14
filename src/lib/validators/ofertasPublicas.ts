import { z } from "zod";

const numeroQuery = (defecto: number, min: number, max: number) =>
  z.preprocess(
    (valor) =>
      valor === "" || valor === null || valor === undefined ? undefined : valor,
    z.coerce.number().int().min(min).max(max).default(defecto),
  );

export const listOfertasPublicasQuerySchema = z.object({
  q: z.string().trim().max(120, "Máximo 120 caracteres").default(""),
  categoria: z
    .string()
    .trim()
    .max(120, "Máximo 120 caracteres")
    .default(""),
  subcategoria: z
    .string()
    .trim()
    .max(120, "Máximo 120 caracteres")
    .default(""),
  comercioId: z
    .string()
    .trim()
    .max(40, "Máximo 40 caracteres")
    .default(""),
  take: numeroQuery(60, 1, 60),
});

export type ListOfertasPublicasQueryInput = z.infer<
  typeof listOfertasPublicasQuerySchema
>;
