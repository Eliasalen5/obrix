import { request } from "./httpClient";
import type { Atributo, Categoria, Id, Marca, Producto, Sinonimo, Tipo, Atributos } from "@/lib/obrix/dominio/tipos";
import type { PropuestaTipo } from "@/lib/obrix/dominio/tipificar";
import type { z } from "zod";
import type {
  atributoSchema, categoriaSchema, marcaSchema, productoSchema, sinonimoSchema, tipoCambiosSchema,
} from "@/lib/validators/obrix";
import type * as servidor from "@/lib/obrix/servidor/api";

export type { ApiResult, ApiErrorDetail } from "./httpClient";

export type DatosCategoria = z.input<typeof categoriaSchema>;
export type DatosAtributo = z.input<typeof atributoSchema>;
export type DatosMarca = z.input<typeof marcaSchema>;
export type DatosSinonimo = z.input<typeof sinonimoSchema>;
export type DatosProducto = z.input<typeof productoSchema>;
export type CambiosTipo = z.input<typeof tipoCambiosSchema>;
export type ProductoListado = Awaited<ReturnType<typeof servidor.listarProductos>>[number];
export type TipoListado = Awaited<ReturnType<typeof servidor.obtenerTipos>>[number];
export interface AtributosDeCategoria {
  propios: Atributo[];
  todos: Atributo[];
}

const BASE = "/api/v1/obrix/admin";
const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});
const borrar = (url: string) => request<undefined>(url, { method: "DELETE" });

/** Catálogo maestro: solo ADMIN. Mismos nombres que usaban las pantallas del prototipo. */
export const obrixAdminApi = {
  // Categorías y atributos
  obtenerCategorias: () => request<Categoria[]>(`${BASE}/categorias`),
  guardarCategoria: (id: Id | null, datos: DatosCategoria) =>
    request<Categoria>(id ? `${BASE}/categorias/${id}` : `${BASE}/categorias`, json(id ? "PUT" : "POST", datos)),
  eliminarCategoria: (id: Id) => borrar(`${BASE}/categorias/${id}`),
  obtenerAtributos: (categoriaId: Id) => request<AtributosDeCategoria>(`${BASE}/categorias/${categoriaId}/atributos`),
  guardarAtributo: (id: Id | null, datos: DatosAtributo) =>
    request<Atributo>(id ? `${BASE}/atributos/${id}` : `${BASE}/atributos`, json(id ? "PUT" : "POST", datos)),
  eliminarAtributo: (id: Id) => borrar(`${BASE}/atributos/${id}`),

  // Marcas y sinónimos
  obtenerMarcas: () => request<Marca[]>(`${BASE}/marcas`),
  guardarMarca: (id: Id | null, datos: DatosMarca) =>
    request<Marca>(id ? `${BASE}/marcas/${id}` : `${BASE}/marcas`, json(id ? "PUT" : "POST", datos)),
  eliminarMarca: (id: Id) => borrar(`${BASE}/marcas/${id}`),
  obtenerSinonimos: () => request<Sinonimo[]>(`${BASE}/sinonimos`),
  guardarSinonimo: (id: Id | null, datos: DatosSinonimo) =>
    request<Sinonimo>(id ? `${BASE}/sinonimos/${id}` : `${BASE}/sinonimos`, json(id ? "PUT" : "POST", datos)),
  eliminarSinonimo: (id: Id) => borrar(`${BASE}/sinonimos/${id}`),

  // Productos
  listarProductos: (filtro: { texto?: string; categoriaId?: Id | null; estado?: Producto["estado"] | null } = {}) => {
    const q = new URLSearchParams();
    if (filtro.texto?.trim()) q.set("texto", filtro.texto.trim());
    if (filtro.categoriaId != null) q.set("categoriaId", String(filtro.categoriaId));
    if (filtro.estado) q.set("estado", filtro.estado);
    const qs = q.toString();
    return request<ProductoListado[]>(`${BASE}/productos${qs ? `?${qs}` : ""}`);
  },
  obtenerProducto: (id: Id) => request<Producto>(`${BASE}/productos/${id}`),
  guardarProducto: (id: Id | null, datos: DatosProducto) =>
    request<Producto>(id ? `${BASE}/productos/${id}` : `${BASE}/productos`, json(id ? "PUT" : "POST", datos)),
  eliminarProducto: (id: Id) => borrar(`${BASE}/productos/${id}`),

  // Tipos de la Consola
  obtenerTipos: () => request<TipoListado[]>(`${BASE}/tipos`),
  guardarTipo: (id: string, cambios: CambiosTipo) => request<Tipo>(`${BASE}/tipos/${id}`, json("PUT", cambios)),
  sugerirTipo: (texto: string) => request<PropuestaTipo>(`${BASE}/tipos/sugerir?texto=${encodeURIComponent(texto)}`),
};

export type { Atributos };
