import type { Unidad } from './tipos';

/** Unidades aceptadas (UN/CEFACT Rec. 20), con su factor a la unidad base. */
export const UNIDADES: Unidad[] = [
  { codigo: 'C62', nombre: 'unidad', simbolo: 'unidad', dimension: 'conteo', factorBase: 1, esBase: true },
  { codigo: 'H87', nombre: 'pieza', simbolo: 'pieza', dimension: 'conteo', factorBase: 1, esBase: false },
  { codigo: 'KGM', nombre: 'kilogramo', simbolo: 'kg', dimension: 'masa', factorBase: 1, esBase: true },
  { codigo: 'GRM', nombre: 'gramo', simbolo: 'g', dimension: 'masa', factorBase: 0.001, esBase: false },
  { codigo: 'LTR', nombre: 'litro', simbolo: 'L', dimension: 'volumen', factorBase: 1, esBase: true },
  { codigo: 'MLT', nombre: 'mililitro', simbolo: 'mL', dimension: 'volumen', factorBase: 0.001, esBase: false },
  { codigo: 'MTQ', nombre: 'metro cúbico', simbolo: 'm³', dimension: 'volumen', factorBase: 1000, esBase: false },
  { codigo: 'MTR', nombre: 'metro', simbolo: 'm', dimension: 'longitud', factorBase: 1, esBase: true },
  { codigo: 'CMT', nombre: 'centímetro', simbolo: 'cm', dimension: 'longitud', factorBase: 0.01, esBase: false },
  { codigo: 'MMT', nombre: 'milímetro', simbolo: 'mm', dimension: 'longitud', factorBase: 0.001, esBase: false },
  { codigo: 'MTK', nombre: 'metro cuadrado', simbolo: 'm²', dimension: 'superficie', factorBase: 1, esBase: true },
];

const POR_CODIGO = new Map(UNIDADES.map((u) => [u.codigo, u]));

export function unidad(codigo: string): Unidad {
  const u = POR_CODIGO.get(codigo);
  if (!u) throw new Error(`Unidad desconocida: ${codigo}`);
  return u;
}

export function unidadBaseDe(codigo: string): Unidad {
  const dim = unidad(codigo).dimension;
  return UNIDADES.find((u) => u.dimension === dim && u.esBase)!;
}

/** Cantidad expresada en la unidad base de su dimensión (25 kg -> 25; 500 g -> 0,5). */
export function cantidadEnBase(cantidad: number, codigo: string): number {
  return cantidad * unidad(codigo).factorBase;
}

/** precio por unidad base = precio / (cantidad × factor a la base). */
export function precioPorUnidadBase(precio: number, cantidad: number, codigo: string): number {
  const base = cantidadEnBase(cantidad, codigo);
  return base > 0 ? precio / base : 0;
}

/** Lo que escribe un local en la columna "unidad" -> código UN/CEFACT. */
export function codigoDesdeTexto(texto: string | null | undefined): string | null {
  if (!texto) return null;
  const t = texto.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace('²', '2').replace('³', '3').replace(/\.$/, '');
  if (POR_CODIGO.has(t.toUpperCase())) return t.toUpperCase();
  const tabla: Array<[RegExp, string]> = [
    [/^(u|un|unid|unidad|unidades|ud|uds|c62)$/, 'C62'],
    [/^(pieza|piezas|pza|pzas)$/, 'H87'],
    [/^(kg|kgs|kilo|kilos|kilogramo|kilogramos)$/, 'KGM'],
    [/^(g|gr|grs|gramo|gramos)$/, 'GRM'],
    [/^(l|lt|lts|litro|litros)$/, 'LTR'],
    [/^(ml|cc|mililitro|mililitros)$/, 'MLT'],
    [/^(m3|mt3|metro cubico|metros cubicos)$/, 'MTQ'],
    [/^(m|mt|mts|metro|metros)$/, 'MTR'],
    [/^(cm|centimetro|centimetros)$/, 'CMT'],
    [/^(mm|milimetro|milimetros)$/, 'MMT'],
    [/^(m2|mt2|metro cuadrado|metros cuadrados)$/, 'MTK'],
  ];
  return tabla.find(([re]) => re.test(t))?.[1] ?? null;
}

const pesos = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 2 });
const numero = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 3 });

export function formatoPesos(valor: number): string {
  return pesos.format(valor);
}

export function formatoNumero(valor: number): string {
  return numero.format(valor);
}

/** "$ 1.234,50 / kg" */
export function formatoPrecioUnidad(precioBase: number, codigo: string): string {
  return `${formatoPesos(precioBase)} / ${unidadBaseDe(codigo).simbolo}`;
}

/** "20 L", "100 unidad", "2,03 m²" */
export function formatoContenido(cantidad: number, codigo: string): string {
  const u = unidad(codigo);
  const simbolo = u.dimension === 'conteo' ? (cantidad === 1 ? 'unidad' : 'unidades') : u.simbolo;
  return `${formatoNumero(cantidad)} ${simbolo}`;
}
