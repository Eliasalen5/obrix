"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";

export const MAXIMO_COMPARADOR = 4;
const CLAVE = "obrix.comparador";

interface ContextoComparador {
  ids: number[];
  agregar: (id: number) => boolean;
  quitar: (id: number) => void;
  vaciar: () => void;
}

const Ctx = createContext<ContextoComparador>({ ids: [], agregar: () => false, quitar: () => undefined, vaciar: () => undefined });

/** Productos elegidos para comparar (hasta 4). Se guardan en la pestaña, no en el servidor. */
export function ComparadorProvider({ children }: { children: React.ReactNode }) {
  const [ids, setIds] = useState<number[]>([]);
  const [listo, setListo] = useState(false);

  useEffect(() => {
    try {
      const guardado = JSON.parse(sessionStorage.getItem(CLAVE) ?? "[]") as unknown;
      if (Array.isArray(guardado)) setIds(guardado.filter((x): x is number => Number.isInteger(x)).slice(0, MAXIMO_COMPARADOR));
    } catch {
      // sin almacenamiento o dato roto: arranca vacío
    }
    setListo(true);
  }, []);

  useEffect(() => {
    if (!listo) return;
    try {
      sessionStorage.setItem(CLAVE, JSON.stringify(ids));
    } catch {
      // sin espacio: sigue en memoria
    }
  }, [ids, listo]);

  const valor = useMemo<ContextoComparador>(
    () => ({
      ids,
      agregar: (id) => {
        if (ids.includes(id)) return true;
        if (ids.length >= MAXIMO_COMPARADOR) return false;
        setIds([...ids, id]);
        return true;
      },
      quitar: (id) => setIds(ids.filter((x) => x !== id)),
      vaciar: () => setIds([]),
    }),
    [ids],
  );
  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>;
}

export const useComparador = () => useContext(Ctx);
