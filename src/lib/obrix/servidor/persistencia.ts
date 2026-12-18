// Carga y guardado de los datos de Obrix.
//
//   leerObrix(fn)     carga las tablas, corre `fn` (que usa las reglas de api.ts) y devuelve su resultado.
//   escribirObrix(fn) lo mismo dentro de una transacción: al terminar guarda solo lo que cambió
//                     (altas, modificaciones y bajas). Si `fn` lanza un error no se guarda nada.
//
// Las escrituras se serializan con un bloqueo de la base (una a la vez), porque los ids nuevos
// se calculan a partir del máximo actual.
import { Prisma } from "@/generated/prisma/client";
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
      const t0 = Date.now();
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${CLAVE_BLOQUEO}::bigint)`;
      const antes = await cargarDatos(tx, opciones, true);
      const t1 = Date.now();
      const contexto = { datos: structuredClone(antes), revisor: opciones.revisor ?? "Administrador" };
      const resultado = await correrEnContexto(contexto, fn);
      const t2 = Date.now();
      await guardarDiferencias(tx, antes, contexto.datos);
      medir(`cargar ${t1 - t0} ms, reglas ${t2 - t1} ms, guardar ${Date.now() - t2} ms`);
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

/** Con OBRIX_TIEMPOS=1 muestra cuánto tarda cada etapa de una escritura (para medir, no para producción). */
function medir(texto: string) {
  if (process.env.OBRIX_TIEMPOS) console.log(`[obrix] ${texto}`);
}

const TABLAS_QUE_SE_BORRAN_PRIMERO = new Set<string>(["ofertas", "sugerencias", "filasImportacion", "importaciones"]);
const UMBRAL_LOTE = 20;
const TAMANO_LOTE = 500;

const aColumna = (campo: string) => campo.replace(/[A-Z]/g, (m) => `_${m.toLowerCase()}`);

/**
 * Muchas filas modificadas (una importación): un UPDATE por cada 500 en vez de uno por fila,
 * que contra una base remota tarda más que el tiempo de la transacción. Postgres convierte los
 * valores al tipo de cada columna (jsonb_populate_recordset), así que no hace falta declararlos.
 * Los nombres de columna son los de los campos en snake_case, como en el esquema de Prisma.
 */
async function actualizarEnLote(c: Cliente, t: Tabla, campoId: string, filas: Record<string, unknown>[]): Promise<void> {
  const columnas = Object.keys(filas[0]).filter((k) => k !== campoId && k !== "createdAt" && !t.soloAlta?.includes(k));
  const nombres = columnas.concat(campoId).map(aColumna);
  if (!nombres.every((n) => /^[a-z][a-z0-9_]*$/.test(n)) || !/^[a-z][a-z0-9_]*$/.test(t.sql)) {
    throw new Error("Nombre de columna o tabla inválido");
  }
  const asignaciones = columnas.map((k) => `"${aColumna(k)}" = r."${aColumna(k)}"`).join(", ");
  const idCol = aColumna(campoId);
  for (let i = 0; i < filas.length; i += TAMANO_LOTE) {
    const lote = filas.slice(i, i + TAMANO_LOTE).map((f) => {
      const fila: Record<string, unknown> = {};
      for (const k of columnas.concat(campoId)) {
        const v = f[k];
        // Prisma.DbNull / JsonNull son marcadores de Prisma: en la base son NULL.
        fila[aColumna(k)] = v !== null && typeof v === "object" && !Array.isArray(v) && !(v instanceof Date) && isMarcadorNulo(v) ? null : v;
      }
      return fila;
    });
    await c.$executeRawUnsafe(
      `UPDATE "${t.sql}" AS t SET ${asignaciones} FROM jsonb_populate_recordset(NULL::"${t.sql}", $1::jsonb) AS r WHERE t."${idCol}" = r."${idCol}"`,
      JSON.stringify(lote),
    );
  }
}

function isMarcadorNulo(v: object): boolean {
  return v === Prisma.DbNull || v === Prisma.JsonNull || v === Prisma.AnyNull;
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

  // Lo que se reemplaza (misma oferta con el mismo código del local, por ejemplo) se borra ANTES de
  // insertar lo nuevo, para no chocar con las claves únicas. Solo tablas hoja: lo que depende de ellas
  // se borra con ellas o queda en NULL, así que borrarlas primero no rompe ninguna referencia.
  const bajasAntes = bajas.filter(([t]) => TABLAS_QUE_SE_BORRAN_PRIMERO.has(t.nombre));
  const bajasDespues = bajas.filter(([t]) => !TABLAS_QUE_SE_BORRAN_PRIMERO.has(t.nombre));
  for (const [t, claves] of [...bajasAntes].reverse()) {
    await delegado(c, t).deleteMany({ where: { [campoClave(t)]: { in: claves } } });
  }

  // Altas en orden de dependencia (las categorías, de la raíz hacia abajo)
  for (const [t, filas] of altas) {
    const datos = t.nombre === "categorias" ? [...filas].sort((x, y) => (x.nivel as number) - (y.nivel as number)) : filas;
    const t0 = Date.now();
    await delegado(c, t).createMany({ data: datos });
    medir(`alta ${t.nombre}: ${datos.length} filas en ${Date.now() - t0} ms`);
  }
  for (const [t, claves, mapa] of cambios) {
    const campo = campoClave(t);
    const t0 = Date.now();
    if (claves.length > UMBRAL_LOTE) {
      await actualizarEnLote(c, t, campo, claves.map((k) => mapa.get(k)!));
    } else {
      for (const k of claves) {
        const { [campo]: _omitida, createdAt: _creada, ...datos } = mapa.get(k)!;
        void _omitida; void _creada;
        for (const k2 of t.soloAlta ?? []) delete datos[k2];
        await delegado(c, t).update({ where: { [campo]: k }, data: datos });
      }
    }
    medir(`cambios ${t.nombre}: ${claves.length} filas en ${Date.now() - t0} ms`);
  }
  // Bajas al revés: primero lo que depende de otras tablas
  for (const [t, claves] of [...bajasDespues].reverse()) {
    await delegado(c, t).deleteMany({ where: { [campoClave(t)]: { in: claves } } });
  }

  // Los ids nuevos se insertaron a mano: la secuencia de la base sigue desde el último.
  for (const [t] of altas.filter(([t]) => t.serial)) {
    await c.$executeRawUnsafe(
      `SELECT setval(pg_get_serial_sequence('${t.sql}', 'id'), COALESCE(MAX(id), 1), MAX(id) IS NOT NULL) FROM ${t.sql}`,
    );
  }
}
