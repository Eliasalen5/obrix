"use client";

import { useEffect, useState } from "react";
import { obrixLocalApi, type ApiResult, type ReferenciasLocal } from "@/lib/api/obrixLocalClient";

/** Cliente del comercio. El local sale de la sesión del servidor: acá nunca se manda. */
export const cruda = obrixLocalApi();

/** Devuelve los datos o lanza un Error con el mensaje del servidor. */
export function desenvolver<T>(r: ApiResult<T>): T {
  if (!r.ok) throw new Error(r.error);
  return r.data;
}

type Cruda = typeof cruda;
type SinResultado<F> = F extends (...args: infer A) => Promise<ApiResult<infer T>> ? (...args: A) => Promise<T> : never;

/** Las mismas llamadas, pero lanzan error en vez de devolver {ok:false}: cómodas para formularios con try/catch. */
export const api = Object.fromEntries(
  Object.entries(cruda).map(([nombre, f]) => [nombre, async (...args: unknown[]) => desenvolver(await (f as (...a: unknown[]) => Promise<ApiResult<unknown>>)(...args))]),
) as { [K in keyof Cruda]: SinResultado<Cruda[K]> };

// Marcas, categorías y tipos casi no cambian: se piden una vez por carga de página.
let referencias: Promise<ReferenciasLocal> | null = null;

export function cargarReferencias(): Promise<ReferenciasLocal> {
  if (!referencias) {
    referencias = cruda.referencias().then(desenvolver);
    referencias.catch(() => (referencias = null));
  }
  return referencias;
}

/** Fuerza a volver a pedirlas (por ejemplo, después de crear una marca nueva). */
export function olvidarReferencias() {
  referencias = null;
}

export function useReferencias(): ReferenciasLocal | undefined {
  const [datos, setDatos] = useState<ReferenciasLocal>();
  useEffect(() => {
    let vigente = true;
    cargarReferencias().then((r) => vigente && setDatos(r), () => undefined);
    return () => {
      vigente = false;
    };
  }, []);
  return datos;
}
