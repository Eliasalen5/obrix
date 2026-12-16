// Carga y guardado de los datos de Obrix.
//
//   leerObrix(fn)     carga las tablas, corre `fn` (que usa las reglas de api.ts) y devuelve su resultado.
//   escribirObrix(fn) lo mismo dentro de una transacción: al terminar guarda solo lo que cambió
//                     (altas, modificaciones y bajas). Si `fn` lanza un error no se guarda nada.
//
// Las escrituras se serializan con un bloqueo de la base (una a la vez), porque los ids nuevos
// se calculan a partir del máximo actual.
import { prisma } from "@/lib/prisma";
import type { Datos } from "../dominio/tipos";
import { correrEnContexto } from "./contexto";
import { DELEGADO, TABLAS, type Cliente, type Tabla } from "./mapeo";

const VERSION_DATOS = 2;
const CLAVE_BLOQUEO = 7_001_001;

export interface OpcionesDatos {
  /**
   * Cargar también las filas de cada importación (pueden ser muchas). Solo hace falta para
   * ver el detalle de una importación; para crear importaciones no se necesitan.
   */
  filas?: boolean;
  /** Quien opera (queda en revisadoPor). Por defecto, "Administrador". */
  revisor?: string;
}

type Delegado = {
  findMany: (args?: unknown) => Promise<unknown[]>;
  createMany: (args: { data: unknown[] }) => Promise<unknown>;
  update: (args: { where: Record<string, unknown>; data: unknown }) => Promise<unknown>;
  deleteMany: (args: { where: Record<string, unknown> }) => Promise<unknown>;
  aggregate: (args: { _max: Record<string, true> }) => Promise<{ _max: Record<string, number | null> }>;
};

const delegado = (c: Cliente, t: Tabla) => c[DELEGADO[t.nombre]] as unknown as Delegado;
const campoClave = (t: Tabla) => (t.nombre === "unidades" ? "codigo" : "id");

export async function cargarDatos(
  c: Cliente,
  opciones: OpcionesDatos = {},
  conSecuencias = false,
): Promise<Datos> {
  const datos = { version: VERSION_DATOS, secuencias: {} } as unknown as Datos;
  const cargadas = await Promise.all(
    TABLAS.map(async (t) => {
      if (t.nombre === "filasImportacion" && !opciones.filas) return [] as unknown[];
      return t.leer(c);
    }),
  );
  TABLAS.forEach((t, i) => {
    (datos as unknown as Record<string, unknown>)[t.nombre] = cargadas[i];
  });
  // Solo las escrituras necesitan ids nuevos: siguen del máximo actual de cada tabla.
  if (conSecuencias) {
    for (const t of TABLAS.filter((x) => x.serial)) {
      const filas = (datos as unknown as Record<string, Array<{ id: number }>>)[t.nombre];
      if (t.nombre === "filasImportacion" && !opciones.filas) {
        datos.secuencias[t.nombre] = (await delegado(c, t).aggregate({ _max: { id: true } }))._max.id ?? 0;
      } else {
        datos.secuencias[t.nombre] = filas.reduce((m, f) => Math.max(m, f.id), 0);
      }
    }
  }
  return datos;
}

/** Corre `fn` con los datos cargados. Solo lectura: lo que `fn` cambie en memoria no se guarda. */
export async function leerObrix<T>(fn: () => Promise<T>, opciones: OpcionesDatos = {}): Promise<T> {
  const datos = await cargarDatos(prisma, opciones);
  return correrEnContexto({ datos, revisor: opciones.revisor ?? "Administrador" }, fn);
}

/** Corre `fn` en una transacción y guarda las diferencias. Si `fn` falla, no se guarda nada. */
export async function escribirObrix<T>(fn: () => Promise<T>, opciones: OpcionesDatos = {}): Promise<T> {
  return prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${CLAVE_BLOQUEO}::bigint)`;
      const antes = await cargarDatos(tx, opciones, true);
      const contexto = { datos: structuredClone(antes), revisor: opciones.revisor ?? "Administrador" };
      const resultado = await correrEnContexto(contexto, fn);
      await guardarDiferencias(tx, antes, contexto.datos);
      return resultado;
    },
    { timeout: 60_000, maxWait: 15_000 },
  );
}

type FilasPorClave = Map<string | number, { fila: Record<string, unknown>; firma: string }>;

function indexar(t: Tabla, datos: Datos): FilasPorClave {
  const filas = (datos as unknown as Record<string, unknown[]>)[t.nombre] ?? [];
  const mapa: FilasPorClave = new Map();
  for (const x of filas) {
    const fila = t.aDb(x as never, datos);
    mapa.set(t.clave(x as never), { fila, firma: JSON.stringify(fila) });
  }
  return mapa;
}

/** Escribe en la base lo que cambió entre `antes` y `despues`. */
export async function guardarDiferencias(c: Cliente, antes: Datos, despues: Datos): Promise<void> {
  const altas: Array<[Tabla, Record<string, unknown>[]]> = [];
  const cambios: Array<[Tabla, Array<string | number>, Map<string | number, Record<string, unknown>>]> = [];
  const bajas: Array<[Tabla, Array<string | number>]> = [];

  for (const t of TABLAS) {
    const a = indexar(t, antes);
    const d = indexar(t, despues);
    const nuevas = [...d.entries()].filter(([k]) => !a.has(k)).map(([, v]) => v.fila);
    const modificadas = new Map<string | number, Record<string, unknown>>();
    for (const [k, v] of d) {
      const previa = a.get(k);
      if (previa && previa.firma !== v.firma) modificadas.set(k, v.fila);
    }
    const borradas = [...a.keys()].filter((k) => !d.has(k));
    if (nuevas.length) altas.push([t, nuevas]);
    if (modificadas.size) cambios.push([t, [...modificadas.keys()], modificadas]);
    if (borradas.length) bajas.push([t, borradas]);
  }

  // Altas en orden de dependencia (las categorías, de la raíz hacia abajo)
  for (const [t, filas] of altas) {
    const datos = t.nombre === "categorias" ? [...filas].sort((x, y) => (x.nivel as number) - (y.nivel as number)) : filas;
    await delegado(c, t).createMany({ data: datos });
  }
  for (const [t, claves, mapa] of cambios) {
    const campo = campoClave(t);
    for (const k of claves) {
      const { [campo]: _omitida, createdAt: _creada, ...datos } = mapa.get(k)!;
      void _omitida; void _creada;
      await delegado(c, t).update({ where: { [campo]: k }, data: datos });
    }
  }
  // Bajas al revés: primero lo que depende de otras tablas
  for (const [t, claves] of [...bajas].reverse()) {
    await delegado(c, t).deleteMany({ where: { [campoClave(t)]: { in: claves } } });
  }

  // Los ids nuevos se insertaron a mano: la secuencia de la base sigue desde el último.
  for (const [t] of altas.filter(([t]) => t.serial)) {
    await c.$executeRawUnsafe(
      `SELECT setval(pg_get_serial_sequence('${t.sql}', 'id'), COALESCE(MAX(id), 1), MAX(id) IS NOT NULL) FROM ${t.sql}`,
    );
  }
}
