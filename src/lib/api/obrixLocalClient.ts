import { request } from "./httpClient";
import type { z } from "zod";
import type { Categoria, Atributo, FilaImportacion, Id, Importacion, Local, MapeoColumnas, Marca, Oferta, Producto, Unidad } from "@/lib/obrix/dominio/tipos";
import type { ofertaSchema, productoNuevoSchema } from "@/lib/validators/obrix";
import type { PropuestaTipo } from "@/lib/obrix/dominio/tipificar";
import type { Zona } from "@/lib/zonas";
import type * as servidor from "@/lib/obrix/servidor/api";

export type { ApiResult, ApiErrorDetail } from "./httpClient";

export type DatosOferta = z.input<typeof ofertaSchema>;
export type DatosProductoNuevo = z.input<typeof productoNuevoSchema>;
export type OfertaDetallada = Awaited<ReturnType<typeof servidor.ofertasDelLocal>>[number];
export type ProductoParecido = Awaited<ReturnType<typeof servidor.buscarParecidos>>[number];
export type ClasificacionSugerida = Awaited<ReturnType<typeof servidor.sugerirClasificacion>>;
export type TipoListado = Awaited<ReturnType<typeof servidor.obtenerTipos>>[number];
export interface ReferenciasLocal {
  local: Local | null;
  marcas: Marca[];
  categorias: Categoria[];
  tipos: TipoListado[];
  unidades: Unidad[];
}

const BASE = "/api/v1/obrix/local";
const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

/**
 * Carga del comercio. El local sale de la sesión: un COMERCIO no manda localId (aunque lo
 * mande, se ignora). Un ADMIN indica con qué local trabajar en `localId`.
 */
export function obrixLocalApi(localId?: Id) {
  const url = (ruta: string, query: Record<string, string> = {}) => {
    const q = new URLSearchParams(query);
    if (localId != null) q.set("localId", String(localId));
    const qs = q.toString();
    return `${BASE}${ruta}${qs ? `?${qs}` : ""}`;
  };
  return {
    referencias: () => request<ReferenciasLocal>(url("/referencias")),
    obtenerAtributos: (categoriaId: Id) => request<Atributo[]>(url(`/categorias/${categoriaId}/atributos`)),

    ofertasDelLocal: () => request<OfertaDetallada[]>(url("/ofertas")),
    crearOferta: (productoId: Id, oferta: DatosOferta) => request<Oferta>(url("/ofertas"), json("POST", { productoId, oferta })),
    crearProductoYOferta: (producto: DatosProductoNuevo, oferta: DatosOferta) =>
      request<{ producto: Producto; oferta: Oferta }>(url("/ofertas/nuevo-producto"), json("POST", { producto, oferta })),
    actualizarOferta: (ofertaId: Id, cambios: Partial<DatosOferta> & { productoId?: Id | null }) =>
      request<Oferta>(url(`/ofertas/${ofertaId}`), json("PUT", cambios)),
    eliminarOferta: (ofertaId: Id) => request<undefined>(url(`/ofertas/${ofertaId}`), { method: "DELETE" }),

    buscarParecidos: (texto: string) => request<ProductoParecido[]>(url("/parecidos", { texto })),
    sugerirClasificacion: (texto: string) => request<ClasificacionSugerida>(url("/clasificacion", { texto })),

    sugerirTipo: (texto: string) => request<PropuestaTipo>(url("/tipos/sugerir", { texto })),

    guardarZona: (zona: Zona) => request<Local>(url("/zona"), json("PUT", { zona })),

    guardarMapeo: (mapeo: MapeoColumnas) => request<MapeoColumnas>(url("/mapeo"), json("PUT", mapeo)),
    confirmarImportacion: (archivoNombre: string, mapeo: MapeoColumnas, filas: Record<string, string>[]) =>
      request<Importacion>(url("/importaciones"), json("POST", { archivoNombre, mapeo, filas })),
    obtenerImportaciones: () => request<Importacion[]>(url("/importaciones")),
    obtenerFilasImportacion: (importacionId: Id) =>
      request<FilaImportacion[]>(url(`/importaciones/${importacionId}/filas`)),
  };
}
