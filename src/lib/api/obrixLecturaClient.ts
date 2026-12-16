import { request } from "./httpClient";
import type { FiltrosBusqueda, RespuestaBusqueda } from "@/lib/obrix/dominio/busqueda";
import type { CatalogoConsola } from "@/lib/obrix/dominio/consola";
import type { Categoria, Id, Local } from "@/lib/obrix/dominio/tipos";
import type * as servidor from "@/lib/obrix/servidor/api";

export type { ApiResult, ApiErrorDetail } from "./httpClient";
export type { FiltrosBusqueda, RespuestaBusqueda, CatalogoConsola };

export type FichaProducto = NonNullable<Awaited<ReturnType<typeof servidor.obtenerFicha>>>;
export type Alternativas = Awaited<ReturnType<typeof servidor.obtenerAlternativas>>;
export type LocalPublico = Omit<Local, "mapeoExcel">;
export interface Referencias {
  locales: LocalPublico[];
  categorias: Categoria[];
}

const BASE = "/api/v1/obrix";

/** Arma la query de /buscar: ids separados por coma y atributos en JSON. */
export function armarQueryBusqueda(f: FiltrosBusqueda): string {
  const q = new URLSearchParams();
  if (f.texto?.trim()) q.set("texto", f.texto.trim());
  if (f.categoriaId != null) q.set("categoriaId", String(f.categoriaId));
  if (f.marcaIds?.length) q.set("marcaIds", f.marcaIds.join(","));
  if (f.localIds?.length) q.set("localIds", f.localIds.join(","));
  if (f.precioMin != null) q.set("precioMin", String(f.precioMin));
  if (f.precioMax != null) q.set("precioMax", String(f.precioMax));
  const atributos = Object.fromEntries(Object.entries(f.atributos ?? {}).filter(([, v]) => v.length > 0));
  if (Object.keys(atributos).length > 0) q.set("atributos", JSON.stringify(atributos));
  const qs = q.toString();
  return qs ? `?${qs}` : "";
}

/** Lecturas públicas de Obrix: buscador, ficha, comparador y catálogo de la Consola. */
export const obrixLecturaApi = {
  referencias: () => request<Referencias>(`${BASE}/referencias`),
  buscar: (filtros: FiltrosBusqueda, init?: RequestInit) =>
    request<RespuestaBusqueda>(`${BASE}/buscar${armarQueryBusqueda(filtros)}`, init),
  obtenerFicha: (id: Id) => request<FichaProducto>(`${BASE}/productos/${id}`),
  obtenerAlternativas: (id: Id) => request<Alternativas>(`${BASE}/productos/${id}/alternativas`),
  obtenerFichas: (ids: Id[]) => request<FichaProducto[]>(`${BASE}/fichas?ids=${ids.join(",")}`),
  obtenerCatalogoConsola: () => request<CatalogoConsola>(`${BASE}/consola/catalogo`),
};
