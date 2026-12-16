"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { obrixAdminApi, type ApiResult } from "@/lib/api/obrixAdminClient";
import { obrixLecturaApi } from "@/lib/api/obrixLecturaClient";
import { useConsulta as useConsultaBase, type EstadoConsulta } from "../useConsulta";
import type { Atributo, Categoria, Marca } from "@/lib/obrix/dominio/tipos";
import type { TipoListado } from "@/lib/api/obrixAdminClient";

// El prototipo se actualizaba solo al cambiar los datos. Acá cada escritura exitosa sube un contador
// y todas las consultas abiertas se vuelven a pedir.
let version = 0;
const oyentes = new Set<() => void>();
function avisarCambio() {
  version++;
  oyentes.forEach((o) => o());
}
function useVersion() {
  return useSyncExternalStore(
    (o) => {
      oyentes.add(o);
      return () => oyentes.delete(o);
    },
    () => version,
    () => 0,
  );
}

/** Igual que useConsulta, pero se vuelve a ejecutar cuando cualquier pantalla del admin guarda algo. */
export function useConsulta<T>(consulta: () => Promise<ApiResult<T>>, deps: unknown[]): EstadoConsulta<T> {
  const v = useVersion();
  return useConsultaBase(consulta, [v, ...deps]);
}

const ESCRITURAS = /^(guardar|eliminar|resolver|rechazar|aceptar|actualizar|cargar|quitar)/;

type Cruda = typeof obrixAdminApi;

/** Atributos de una categoría, incluidos los heredados (lo que usa el formulario de producto). */
const cruda = {
  ...obrixAdminApi,
  obtenerAtributos: async (categoriaId: number): Promise<ApiResult<Atributo[]>> => {
    const r = await obrixAdminApi.obtenerAtributos(categoriaId);
    return r.ok ? { ok: true, data: r.data.todos } : r;
  },
};
export { cruda };

/** Atributos propios y heredados por separado (pantalla de categorías). */
export const atributosDeCategoria = obrixAdminApi.obtenerAtributos;

type SinResultado<F> = F extends (...args: infer A) => Promise<ApiResult<infer T>> ? (...args: A) => Promise<T> : never;

/** Las mismas llamadas, pero lanzan un Error con el mensaje del servidor, y avisan el cambio si fue una escritura. */
export const api = Object.fromEntries(
  Object.entries(obrixAdminApi).map(([nombre, f]) => [
    nombre,
    async (...args: unknown[]) => {
      const r = await (f as (...a: unknown[]) => Promise<ApiResult<unknown>>)(...args);
      if (!r.ok) throw new Error(r.error);
      if (ESCRITURAS.test(nombre)) avisarCambio();
      return r.data;
    },
  ]),
) as { [K in keyof Cruda]: SinResultado<Cruda[K]> };

export interface ReferenciasAdmin {
  categorias: Categoria[];
  marcas: Marca[];
  tipos: TipoListado[];
}

// Una sola consulta compartida por todos los selectores de la pantalla (la tabla de tipos tiene uno por fila).
let compartida: { version: number; promesa: Promise<ReferenciasAdmin> } | null = null;

function cargarReferencias(v: number): Promise<ReferenciasAdmin> {
  if (!compartida || compartida.version !== v) {
    const promesa = Promise.all([obrixAdminApi.obtenerCategorias(), obrixAdminApi.obtenerMarcas(), obrixAdminApi.obtenerTipos()]).then(([c, m, t]) => {
      if (!c.ok || !m.ok || !t.ok) throw new Error("No se pudieron cargar las categorías, marcas y tipos.");
      return { categorias: c.data, marcas: m.data, tipos: t.data };
    });
    promesa.catch(() => {
      if (compartida?.promesa === promesa) compartida = null;
    });
    compartida = { version: v, promesa };
  }
  return compartida.promesa;
}

/** Categorías, marcas y tipos para los selectores. */
export function useReferencias(): ReferenciasAdmin | undefined {
  const v = useVersion();
  const [datos, setDatos] = useState<ReferenciasAdmin>();
  useEffect(() => {
    let vigente = true;
    cargarReferencias(v).then(
      (r) => vigente && setDatos(r),
      () => undefined,
    );
    return () => {
      vigente = false;
    };
  }, [v]);
  return datos;
}

/** Lecturas públicas que también usa el admin (ficha de un producto, catálogo que ve la Consola). */
export const lectura = obrixLecturaApi;
