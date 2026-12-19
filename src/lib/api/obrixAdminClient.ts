import { request } from "./httpClient";
import type { Atributo, Categoria, Id, Marca, Producto, Sinonimo, Tipo, Atributos } from "@/lib/obrix/dominio/tipos";
import type { PropuestaTipo } from "@/lib/obrix/dominio/tipificar";
import type { z } from "zod";
import type {
  atributoSchema, categoriaSchema, decisionSchema, marcaSchema, productoSchema, sinonimoSchema, tipoCambiosSchema,
} from "@/lib/validators/obrix";
import type * as servidor from "@/lib/obrix/servidor/api";
import type * as pruebas from "@/lib/obrix/servidor/pruebas";
import type { Oferta } from "@/lib/obrix/dominio/tipos";

export type { ApiResult, ApiErrorDetail } from "./httpClient";

export type DatosCategoria = z.input<typeof categoriaSchema>;
export type DatosAtributo = z.input<typeof atributoSchema>;
export type DatosMarca = z.input<typeof marcaSchema>;
export type DatosSinonimo = z.input<typeof sinonimoSchema>;
export type DatosProducto = z.input<typeof productoSchema>;
export type CambiosTipo = z.input<typeof tipoCambiosSchema>;
export type ProductoListado = Awaited<ReturnType<typeof servidor.listarProductos>>[number];
export type TipoListado = Awaited<ReturnType<typeof servidor.obtenerTipos>>[number];
export type SugerenciaDetallada = Awaited<ReturnType<typeof servidor.obtenerSugerencias>>[number];
export type DecisionRevision = z.input<typeof decisionSchema>;
export type ResultadoLote = Awaited<ReturnType<typeof servidor.aceptarEnLote>>;
export type MetricaRevision = Awaited<ReturnType<typeof servidor.metricaRevision>>;
export type CasoDePrueba = pruebas.EscenarioPrueba & { clave: string };
export interface EntornoDePruebas {
  nombreLocal: string;
  localId: number | null;
  grupos: typeof pruebas.GRUPOS;
  etapas: typeof pruebas.ETAPAS;
  escenarios: CasoDePrueba[];
  informe: Awaited<ReturnType<typeof pruebas.informePruebas>>;
}
export type ResultadoCargaPruebas = Awaited<ReturnType<typeof pruebas.cargarPruebas>>;
export interface AtributosDeCategoria {
  propios: Atributo[];
  todos: Atributo[];
}

export interface LocalAdmin {
  id: number;
  nombre: string;
  razonSocial: string;
  cuit: string;
  direccion: string;
  zona: string;
  telefono: string;
  estado: "pendiente" | "activo" | "suspendido";
  createdAt: string;
  ofertas: number;
  usuarios: Array<{ nombre: string; email: string; telefono: string }>;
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

  // Locales (altas de comercio)
  obtenerLocales: () => request<LocalAdmin[]>(`${BASE}/locales`),
  actualizarEstadoLocal: (id: number, estado: LocalAdmin["estado"]) =>
    request<{ id: number; nombre: string; estado: string }>(`${BASE}/locales/${id}`, json("PUT", { estado })),

  // Tipos de la Consola
  obtenerTipos: () => request<TipoListado[]>(`${BASE}/tipos`),
  guardarTipo: (id: string, cambios: CambiosTipo) => request<Tipo>(`${BASE}/tipos/${id}`, json("PUT", cambios)),
  // Cola de revisión
  obtenerSugerencias: (estado: "pendiente" | "revisadas") =>
    request<SugerenciaDetallada[]>(`${BASE}/revision/sugerencias?estado=${estado}`),
  resolverSugerencia: (sugerenciaId: Id, decision: DecisionRevision) =>
    request<{ resuelta: true }>(`${BASE}/revision/sugerencias/${sugerenciaId}/resolver`, json("POST", decision)),
  rechazarSugerencia: (sugerenciaId: Id) =>
    request<undefined>(`${BASE}/revision/sugerencias/${sugerenciaId}/rechazar`, { method: "POST" }),
  aceptarEnLote: (ids: Id[]) => request<ResultadoLote>(`${BASE}/revision/aceptar-lote`, json("POST", { ids })),
  metricaRevision: () => request<MetricaRevision>(`${BASE}/revision/metrica`),

  // Ofertas de cualquier local
  actualizarOferta: (ofertaId: Id, cambios: Partial<Pick<Oferta, "precio" | "cantidad" | "unidadCodigo" | "codigoLocal" | "nombreOriginal" | "presentacion">> & { stock?: boolean | null; productoId?: Id | null }) =>
    request<Oferta>(`${BASE}/ofertas/${ofertaId}`, json("PUT", cambios)),
  aceptarAvisos: (ofertaId: Id, textos: string[]) => request<Oferta>(`${BASE}/ofertas/${ofertaId}/avisos`, json("POST", { textos })),

  // Entorno de pruebas
  obtenerPruebas: () => request<EntornoDePruebas>(`${BASE}/pruebas`),
  cargarPruebas: (codigos: string[], propias = "") => request<ResultadoCargaPruebas>(`${BASE}/pruebas`, json("POST", { codigos, propias })),
  quitarPruebas: () => request<undefined>(`${BASE}/pruebas`, { method: "DELETE" }),

  sugerirTipo: (texto: string) => request<PropuestaTipo>(`${BASE}/tipos/sugerir?texto=${encodeURIComponent(texto)}`),
};

export type { Atributos };
