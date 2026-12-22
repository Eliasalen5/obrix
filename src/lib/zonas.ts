import { z } from "zod";

/**
 * Zonas fijas de Obrix. El cliente tiene una en su perfil y cada local carga la suya: la Consola
 * solo recomienda locales de la misma zona que el cliente. Una zona es solo un texto de esta
 * lista (una provincia, un pueblo, un barrio): no hay coordenadas ni distancias.
 * Se agregan a demanda: sumar el texto acá alcanza.
 */
export const ZONAS = [
  "CABA",
  "GBA Norte",
  "GBA Sur",
  "GBA Oeste",
  "La Plata",
  "Córdoba",
  "Rosario",
  "Mendoza",
  "Mar del Plata",
  "Salta",
  "Tucumán",
  "Baradero",
  "San Pedro",
  "Otra zona",
] as const;

export type Zona = (typeof ZONAS)[number];

export const zonaSchema = z.enum(ZONAS, { message: "Elegí una zona de la lista" });

export const esZona = (valor: unknown): valor is Zona => typeof valor === "string" && (ZONAS as readonly string[]).includes(valor);

/** Zona elegida en la barra por quien todavía no tiene cuenta (localStorage); precarga el registro. */
export const ZONA_GUARDADA_KEY = "obrix:zona";
