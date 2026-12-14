import { request } from "./httpClient";

export type OfertaPublicaComercio = {
  id: string;
  nombre: string;
  direccion: string;
  localidad: string;
  provincia: string;
};

export type OfertaPublicaProducto = {
  id: string;
  nombre: string;
  unidad: string;
  marca: string;
  categoria: { nombre: string };
  subcategoria: { nombre: string } | null;
};

export type OfertaPublica = {
  id: string;
  precio: number;
  stock: number;
  marca: string;
  presentacion: string;
  producto: OfertaPublicaProducto;
  comercio: OfertaPublicaComercio;
};

export type ListOfertasPublicasOptions = {
  q?: string;
  categoria?: string;
  subcategoria?: string;
  comercioId?: string;
  take?: number;
  signal?: AbortSignal;
};

const BASE = "/api/v1/public/ofertas";

export const ofertasPublicasApi = {
  list: (opts: ListOfertasPublicasOptions = {}) => {
    const params = new URLSearchParams();
    if (opts.q) params.set("q", opts.q);
    if (opts.categoria) params.set("categoria", opts.categoria);
    if (opts.subcategoria) params.set("subcategoria", opts.subcategoria);
    if (opts.comercioId) params.set("comercioId", opts.comercioId);
    if (opts.take !== undefined) params.set("take", String(opts.take));
    const qs = params.toString();
    return request<OfertaPublica[]>(`${BASE}${qs ? `?${qs}` : ""}`, {
      signal: opts.signal,
    });
  },
};
