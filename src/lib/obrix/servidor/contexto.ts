// Contexto de datos de una operación de Obrix en el servidor.
//
// Las reglas de negocio (api.ts) trabajan sobre un objeto `Datos` en memoria. En el
// servidor, cada pedido carga ese objeto desde la base, corre las reglas y guarda lo que
// cambió (ver persistencia.ts). Acá vive el reemplazo del almacén del navegador: da
// `obtenerDatos`, `mutar` y `siguienteId` con la misma firma, pero atados al pedido actual.
import { AsyncLocalStorage } from "node:async_hooks";
import type { Datos } from "../dominio/tipos";

export interface ContextoObrix {
  datos: Datos;
  /** Nombre de quien opera (queda en revisadoPor de las sugerencias). */
  revisor: string;
}

const almacen = new AsyncLocalStorage<ContextoObrix>();

export function correrEnContexto<T>(contexto: ContextoObrix, fn: () => Promise<T>): Promise<T> {
  return almacen.run(contexto, fn);
}

function actual(): ContextoObrix {
  const c = almacen.getStore();
  if (!c) throw new Error("Operación de Obrix fuera de un contexto de datos (usar leerObrix o escribirObrix).");
  return c;
}

export function obtenerDatos(): Datos {
  return actual().datos;
}

/** Quien opera. Reemplaza a la constante REVISOR del prototipo. */
export function revisorActual(): string {
  return actual().revisor;
}

/** Aplica cambios sobre una copia: si `fn` lanza un error, no queda nada a medias. */
export function mutar<T>(fn: (d: Datos) => T): T {
  const c = actual();
  const copia: Datos = structuredClone(c.datos);
  const resultado = fn(copia);
  c.datos = copia;
  return resultado;
}

export function siguienteId(d: Datos, tabla: keyof Datos): number {
  const actualId = d.secuencias[tabla] ?? 0;
  d.secuencias[tabla] = actualId + 1;
  return actualId + 1;
}
