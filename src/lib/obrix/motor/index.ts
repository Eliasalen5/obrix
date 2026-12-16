// Acceso tipado al motor de la Consola (src/motor/motor.js).
// El motor es JavaScript sin módulos: al importarlo deja todo en globalThis.Obrix.
// Acá se declaran solo las partes que usa el resto de la app.
import './motor.js';

export type ConfianzaMotor = 'alta' | 'media' | 'baja';

export interface TipoMotor {
  id: string;
  nombre: string;
  rubro: string;
  familia: string;
  unidadBase: string;
  presentaciones: Array<{ cantidad: number; unidad: string; envase: string }>;
  alias: string[];
  desperdicio: number;
  precioRef: number;
  equiv?: Record<string, number>;
  herramienta?: boolean;
  reutilizable?: boolean;
}

export interface ProductoNormalizado {
  texto: string;
  tipoId: string | null;
  confianza: ConfianzaMotor;
  candidatos: Array<{ tipoId: string; puntaje?: number }>;
  presentacion: { cantidad: number; unidad: string } | null;
  marca: string | null;
  precio: number | null;
  advertencias: string[];
  sugerido: string | null;
}

/** Local con sus ofertas, en el formato que leen las etapas 3 y 4 de la Consola. */
export interface LocalConsola {
  id: string;
  nombre: string;
  direccion: string;
  ubicacion: { lat: number; lng: number } | null;
  ofertas: OfertaConsola[];
}

export interface OfertaConsola {
  id: string;
  tipoId: string;
  nombre: string;
  marca: string;
  cantidad: number;
  unidad: string;
  precio: number;
  stock: boolean | null;
  atributos?: Record<string, string | number | boolean>;
  /** Avisos de los controles del catálogo (datos faltantes, precio raro…). La oferta llega igual. */
  avisos?: string[];
}

export interface DefLocalDemo {
  id: string;
  nombre: string;
  rubro: string;
  direccion: string;
  ubicacion: { lat: number; lng: number };
  factor: number;
  lineas: string[];
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface Motor {
  unidades: {
    UNIDADES: Record<string, { magnitud: string; factor: number }>;
    convertir(cantidad: number, de: string, a: string, equiv?: Record<string, number>): number | null;
  };
  taxonomia: {
    RUBROS: Record<string, string>;
    TIPOS: Record<string, TipoMotor>;
    tipo(id: string): TipoMotor | undefined;
  };
  normalizar: {
    normalizarTexto(s: string): string;
    normalizarProducto(texto: string, precio?: number): ProductoNormalizado;
    detectarMarca(texto: string): string | null;
    usarMarcas(lista: Array<{ nombre: string; alias: string[] }>): void;
  };
  datos: {
    locales: {
      BARRIOS: Record<string, { lat: number; lng: number }>;
      definiciones(): DefLocalDemo[];
      precioDemo(def: DefLocalDemo, linea: string, r: ProductoNormalizado): number;
      stockDemo(localId: string, linea: string): boolean;
      sinCodigo(linea: string): string;
    };
  };
  productosV2: any;
  flujoV2: any;
  conversacionV2: any;
  cantidadesV2: any;
  eleccionV2: any;
  cubrir: any;
}

export function motor(): Motor {
  const O = (globalThis as any).Obrix as Motor | undefined;
  if (!O || !O.flujoV2) throw new Error('No se pudo cargar el motor de la Consola.');
  return O;
}

/** Unidad del catálogo (UN/CEFACT) → símbolo que usa el motor. */
export const UNIDAD_MOTOR: Record<string, string> = {
  C62: 'u',
  H87: 'u',
  KGM: 'kg',
  GRM: 'g',
  LTR: 'L',
  MLT: 'mL',
  MTQ: 'm³',
  MTR: 'm',
  CMT: 'cm',
  MMT: 'mm',
  MTK: 'm²',
};

/** Símbolo del motor → código del catálogo. Las toneladas (t) se pasan a kg aparte. */
export const UNIDAD_CATALOGO: Record<string, string> = {
  u: 'C62',
  kg: 'KGM',
  g: 'GRM',
  L: 'LTR',
  mL: 'MLT',
  'm³': 'MTQ',
  m: 'MTR',
  cm: 'CMT',
  mm: 'MMT',
  'm²': 'MTK',
};

/**
 * Cuánto de la unidad base del tipo trae una presentación, o null si no se puede pasar.
 * Un producto que se vende por unidad (una barra de hierro, una placa, un rollo) en un tipo que se mide
 * en metros o m² se pasa con la única presentación del tipo, o con la medida que dice el nombre.
 */
export function tamanioEnBase(tipoId: string, cantidad: number, unidadCodigo: string, nombre?: string): number | null {
  const O = motor();
  const t = O.taxonomia.tipo(tipoId);
  const u = UNIDAD_MOTOR[unidadCodigo];
  if (!t || !u || !(cantidad > 0)) return null;
  const directo = O.unidades.convertir(cantidad, u, t.unidadBase, t.equiv);
  if (directo != null && directo > 0) return directo;
  if (u !== 'u') return null;
  const enBase = (p: { cantidad: number; unidad: string } | null | undefined) => {
    const v = p ? O.unidades.convertir(p.cantidad, p.unidad, t.unidadBase, t.equiv) : null;
    return v != null && v > 0 ? v : null;
  };
  if (t.presentaciones.length === 1) {
    const v = enBase(t.presentaciones[0]);
    if (v) return v * cantidad;
  }
  if (nombre) {
    const v = enBase(O.normalizar.normalizarProducto(nombre).presentacion);
    if (v) return v * cantidad;
  }
  return null;
}

/** Si la presentación se pasa por la medida del tipo y no por conversión directa. */
export function seVendePorPieza(tipoId: string, unidadCodigo: string): boolean {
  const O = motor();
  const t = O.taxonomia.tipo(tipoId);
  const u = UNIDAD_MOTOR[unidadCodigo];
  return !!t && u === 'u' && O.unidades.convertir(1, 'u', t.unidadBase, t.equiv) == null;
}
