// Tablas de Obrix en la base ↔ tipos del dominio.
// Cada tabla sabe leerse (fila de la base → tipo del dominio) y escribirse (tipo del
// dominio → datos para Prisma). Los Decimal pasan a number y las fechas a texto ISO.
import { Prisma } from "@/generated/prisma/client";
import { textoBusqueda } from "../dominio/catalogo";
import type {
  Atributo, Categoria, Datos, FilaImportacion, Importacion, Local, MapeoColumnas, Marca,
  Oferta, Producto, Sinonimo, Sugerencia, Tipo, Unidad,
} from "../dominio/tipos";

export type Cliente = Prisma.TransactionClient;
type Fila = Record<string, unknown>;

export type NombreTabla =
  | "unidades" | "locales" | "marcas" | "categorias" | "atributos" | "tipos" | "productos"
  | "importaciones" | "ofertas" | "filasImportacion" | "sinonimos" | "sugerencias";

export interface Tabla {
  nombre: NombreTabla;
  /** Nombre de la tabla en PostgreSQL (para ajustar la secuencia). */
  sql: string;
  /** false: la clave no es un id numérico autoincremental (unidades y tipos). */
  serial: boolean;
  clave: (fila: never) => string | number;
  leer: (c: Cliente) => Promise<unknown[]>;
  /** Datos para insertar o actualizar la fila. Sin campos que la base completa sola. */
  aDb: (fila: never, d: Datos) => Fila;
  /** Campos que se guardan al crear la fila pero nunca al modificarla: los cambia otra pantalla. */
  soloAlta?: string[];
}

const iso = (f: Date | null): string | null => (f ? f.toISOString() : null);
const fecha = (s: string | null): Date | null => (s ? new Date(s) : null);
const json = (v: unknown) => (v == null ? Prisma.DbNull : (v as Prisma.InputJsonValue));
const num = (v: Prisma.Decimal | null): number | null => (v == null ? null : Number(v));

// Orden de carga: las que dependen de otras van después.
export const TABLAS: Tabla[] = [
  {
    nombre: "unidades", sql: "obrix_unidades", serial: false,
    clave: (u: Unidad) => u.codigo,
    leer: async (c) =>
      (await c.unidad.findMany()).map((r): Unidad => ({
        codigo: r.codigo, nombre: r.nombre, simbolo: r.simbolo, dimension: r.dimension,
        factorBase: Number(r.factorBase), esBase: r.esBase,
      })),
    aDb: (u: Unidad) => ({ ...u }),
  },
  {
    nombre: "locales", sql: "obrix_locales", serial: true,
    clave: (l: Local) => l.id,
    leer: async (c) =>
      (await c.local.findMany()).map((r): Local => ({
        id: r.id, nombre: r.nombre, direccion: r.direccion, zona: r.zona, telefono: r.telefono,
        mapeoExcel: (r.mapeoExcel as MapeoColumnas | null) ?? null, estado: r.estado,
      })),
    // Lo cambia el admin en "Locales": guardar otro dato del local no tiene que pisar una suspensión
    soloAlta: ["estado"],
    aDb: (l: Local) => ({ ...l, mapeoExcel: json(l.mapeoExcel) }),
  },
  {
    nombre: "marcas", sql: "obrix_marcas", serial: true,
    clave: (m: Marca) => m.id,
    leer: async (c) => (await c.marca.findMany()).map((r): Marca => ({ id: r.id, nombre: r.nombre, alias: r.alias })),
    aDb: (m: Marca) => ({ ...m }),
  },
  {
    nombre: "categorias", sql: "obrix_categorias", serial: true,
    clave: (x: Categoria) => x.id,
    leer: async (c) =>
      (await c.categoria.findMany()).map((r): Categoria => ({
        id: r.id, nombre: r.nombre, padreId: r.padreId, nivel: r.nivel as 1 | 2 | 3,
        etimCodigo: r.etimCodigo, orden: r.orden,
      })),
    aDb: (x: Categoria) => ({ ...x }),
  },
  {
    nombre: "atributos", sql: "obrix_atributos", serial: true,
    clave: (a: Atributo) => a.id,
    leer: async (c) =>
      (await c.atributo.findMany()).map((r): Atributo => ({
        id: r.id, categoriaId: r.categoriaId, clave: r.clave, nombre: r.nombre, tipo: r.tipo,
        unidad: r.unidad, valores: r.tipo === "lista" ? r.valores : null, obligatorio: r.obligatorio,
        filtrable: r.filtrable, claveComparacion: r.claveComparacion, orden: r.orden,
      })),
    aDb: (a: Atributo) => ({ ...a, valores: a.valores ?? [] }),
  },
  {
    nombre: "tipos", sql: "obrix_tipos", serial: false,
    clave: (t: Tipo) => t.id,
    leer: async (c) =>
      (await c.tipo.findMany()).map((r): Tipo => ({
        id: r.id, nombre: r.nombre, rubro: r.rubro, familia: r.familia, categoriaId: r.categoriaId,
        unidadBase: r.unidadBase, atributosFijos: (r.atributosFijos ?? {}) as Tipo["atributosFijos"], activo: r.activo,
      })),
    aDb: (t: Tipo) => ({ ...t, atributosFijos: json(t.atributosFijos) }),
  },
  {
    nombre: "productos", sql: "obrix_productos", serial: true,
    clave: (p: Producto) => p.id,
    leer: async (c) =>
      (await c.producto.findMany()).map((r): Producto => ({
        id: r.id, nombre: r.nombre, marcaId: r.marcaId, categoriaId: r.categoriaId, modelo: r.modelo,
        gtin: r.gtin, tipoId: r.tipoId, atributos: (r.atributos ?? {}) as Producto["atributos"],
        contenido: Number(r.contenido), unidadCodigo: r.unidadCodigo, estado: r.estado,
        textosAlternativos: r.textosAlternativos, creadoPorLocalId: r.creadoPorLocalId,
        createdAt: r.createdAt.toISOString(), revisadoAt: iso(r.revisadoAt),
      })),
    // textoBusqueda lo calcula la aplicación (si cambia una marca o una categoría, cambia el de sus productos)
    aDb: (p: Producto, d) => ({
      ...p, atributos: json(p.atributos), textoBusqueda: textoBusqueda(d, p),
      createdAt: new Date(p.createdAt), revisadoAt: fecha(p.revisadoAt),
    }),
  },
  {
    nombre: "importaciones", sql: "obrix_importaciones", serial: true,
    clave: (i: Importacion) => i.id,
    leer: async (c) =>
      (await c.importacion.findMany()).map((r): Importacion => ({
        id: r.id, localId: r.localId, archivoNombre: r.archivoNombre, createdAt: r.createdAt.toISOString(),
        filasTotales: r.filasTotales, filasValidas: r.filasValidas, filasAdvertencia: r.filasAdvertencia,
        filasError: r.filasError, ofertasNuevas: r.ofertasNuevas, ofertasActualizadas: r.ofertasActualizadas,
        ofertasNoIncluidas: r.ofertasNoIncluidas, mapeo: (r.mapeo ?? {}) as MapeoColumnas,
      })),
    aDb: (i: Importacion) => ({ ...i, mapeo: json(i.mapeo), createdAt: new Date(i.createdAt) }),
  },
  {
    nombre: "ofertas", sql: "obrix_ofertas", serial: true,
    clave: (o: Oferta) => o.id,
    leer: async (c) =>
      (await c.oferta.findMany()).map((r): Oferta => ({
        id: r.id, localId: r.localId, productoId: r.productoId, codigoLocal: r.codigoLocal,
        nombreOriginal: r.nombreOriginal, marcaTexto: r.marcaTexto, gtin: r.gtin, presentacion: r.presentacion,
        descripcion: r.descripcion, categoriaTexto: r.categoriaTexto, precio: Number(r.precio),
        precioAnterior: num(r.precioAnterior), cantidad: Number(r.cantidad), unidadCodigo: r.unidadCodigo,
        precioUnidadBase: Number(r.precioUnidadBase), stock: r.stock, avisosAceptados: r.avisosAceptados,
        estadoEmparejamiento: r.estadoEmparejamiento, enUltimaLista: r.enUltimaLista,
        importacionId: r.importacionId, actualizadoAt: r.actualizadoAt.toISOString(),
        createdAt: r.createdAt.toISOString(),
      })),
    aDb: (o: Oferta) => ({
      ...o, avisosAceptados: o.avisosAceptados ?? [],
      actualizadoAt: new Date(o.actualizadoAt), createdAt: new Date(o.createdAt),
    }),
  },
  {
    nombre: "filasImportacion", sql: "obrix_filas_importacion", serial: true,
    clave: (f: FilaImportacion) => f.id,
    leer: async (c) =>
      (await c.filaImportacion.findMany()).map((r): FilaImportacion => ({
        id: r.id, importacionId: r.importacionId, numeroFila: r.numeroFila,
        datos: r.datos as FilaImportacion["datos"], errores: (r.errores ?? []) as unknown as FilaImportacion["errores"],
        advertencias: (r.advertencias ?? []) as unknown as FilaImportacion["advertencias"], ofertaId: r.ofertaId,
      })),
    aDb: (f: FilaImportacion) => ({
      ...f, datos: json(f.datos), errores: json(f.errores), advertencias: json(f.advertencias),
    }),
  },
  {
    nombre: "sinonimos", sql: "obrix_sinonimos", serial: true,
    clave: (s: Sinonimo) => s.id,
    leer: async (c) =>
      (await c.sinonimo.findMany()).map((r): Sinonimo => ({
        id: r.id, termino: r.termino, equivaleA: r.equivaleA, tipo: r.tipo,
      })),
    aDb: (s: Sinonimo) => ({ ...s }),
  },
  {
    nombre: "sugerencias", sql: "obrix_sugerencias", serial: true,
    clave: (s: Sugerencia) => s.id,
    leer: async (c) =>
      (await c.sugerencia.findMany()).map((r): Sugerencia => ({
        id: r.id, ofertaId: r.ofertaId, tipo: r.tipo, origen: r.origen,
        propuesta: r.propuesta as unknown as Sugerencia["propuesta"], confianza: r.confianza, motivo: r.motivo,
        estado: r.estado, revisadoPor: r.revisadoPor, revisadoAt: iso(r.revisadoAt), createdAt: r.createdAt.toISOString(),
      })),
    aDb: (s: Sugerencia) => ({
      ...s, propuesta: json(s.propuesta), revisadoAt: fecha(s.revisadoAt), createdAt: new Date(s.createdAt),
    }),
  },
];

export const DELEGADO: Record<NombreTabla, keyof Cliente> = {
  unidades: "unidad", locales: "local", marcas: "marca", categorias: "categoria", atributos: "atributo",
  tipos: "tipo", productos: "producto", importaciones: "importacion", ofertas: "oferta",
  filasImportacion: "filaImportacion", sinonimos: "sinonimo", sugerencias: "sugerencia",
};
