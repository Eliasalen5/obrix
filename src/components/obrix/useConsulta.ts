"use client";

import { useEffect, useState } from "react";
import type { ApiResult } from "@/lib/api/httpClient";

export interface EstadoConsulta<T> {
  datos: T | undefined;
  cargando: boolean;
  /** Mensaje del servidor si la consulta falló. */
  error: string | undefined;
  status: number | undefined;
}

/** Corre una consulta a la API al montar y cada vez que cambian las dependencias. */
export function useConsulta<T>(consulta: () => Promise<ApiResult<T>>, deps: unknown[]): EstadoConsulta<T> {
  const [estado, setEstado] = useState<EstadoConsulta<T>>({ datos: undefined, cargando: true, error: undefined, status: undefined });
  useEffect(() => {
    let vigente = true;
    setEstado((e) => ({ ...e, cargando: true }));
    consulta().then((r) => {
      if (!vigente) return;
      setEstado(
        r.ok
          ? { datos: r.data, cargando: false, error: undefined, status: 200 }
          : { datos: undefined, cargando: false, error: r.error, status: r.status },
      );
    });
    return () => {
      vigente = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return estado;
}
