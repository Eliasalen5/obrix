"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import { useSession } from "next-auth/react";
import { cuentaApi } from "@/lib/api/cuentaClient";
import { esZona, ZONA_GUARDADA_KEY, type Zona } from "@/lib/zonas";

// Zona del usuario, compartida por la barra y la Consola: con sesión es la del perfil (API);
// sin sesión, la que eligió en la barra (localStorage), que después precarga el registro.

type Estado = { zona: Zona | null; cargada: boolean; de: string | null };

let estado: Estado = { zona: null, cargada: false, de: null };
const oyentes = new Set<() => void>();
const fijar = (nuevo: Estado) => {
  estado = nuevo;
  oyentes.forEach((o) => o());
};
const suscribir = (o: () => void) => {
  oyentes.add(o);
  return () => oyentes.delete(o);
};
const leer = () => estado;
const INICIAL: Estado = { zona: null, cargada: false, de: null };
let pedido: string | null = null;

/** Para quien ya guardó la zona por otro camino (el perfil): la barra y la Consola la toman sin volver a pedirla. */
export function avisarZona(zona: Zona) {
  if (estado.cargada) fijar({ ...estado, zona });
}

export function useZona() {
  const { data, status } = useSession();
  const userId = (data?.user as { id?: string } | undefined)?.id ?? null;
  const logueado = status === "authenticated" && !!userId;
  const clave = status === "loading" ? null : logueado ? `u:${userId}` : "anonimo";
  const actual = useSyncExternalStore(suscribir, leer, () => INICIAL);

  useEffect(() => {
    if (!clave || estado.de === clave || pedido === clave) return;
    if (clave === "anonimo") {
      const guardada = window.localStorage.getItem(ZONA_GUARDADA_KEY);
      fijar({ zona: esZona(guardada) ? guardada : null, cargada: true, de: clave });
      return;
    }
    pedido = clave;
    fijar({ zona: null, cargada: false, de: null });
    cuentaApi.obtenerZona().then((r) => {
      if (pedido !== clave) return;
      pedido = null;
      fijar({ zona: r.ok ? r.data.zona : null, cargada: true, de: clave });
    });
  }, [clave]);

  /** Cambia la zona: con sesión la guarda en el perfil; sin sesión, en este navegador. */
  const cambiar = useCallback(
    async (zona: Zona): Promise<boolean> => {
      if (!clave) return false;
      if (clave === "anonimo") {
        window.localStorage.setItem(ZONA_GUARDADA_KEY, zona);
        fijar({ zona, cargada: true, de: clave });
        return true;
      }
      const r = await cuentaApi.guardarZona(zona);
      if (r.ok) fijar({ zona: r.data.zona, cargada: true, de: clave });
      return r.ok;
    },
    [clave],
  );

  const lista = actual.cargada && actual.de === clave;
  return { zona: lista ? actual.zona : null, lista, logueado, cambiar };
}
